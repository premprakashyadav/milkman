-- DoodhWala database. Run once in Supabase: SQL Editor > New query > paste > Run.
create extension if not exists pg_trgm;  -- fast text search

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default 'My Dairy',
  phone text not null default '',
  upi_id text not null default ''
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  unit text not null check (unit in ('L','kg')),
  price numeric(10,2) not null default 0 check (price >= 0),
  step numeric(6,3) not null default 0.5 check (step > 0),
  sort int not null default 0,
  active boolean not null default true,
  unique (id, owner_id),
  unique (owner_id, name)
);

create table public.price_history (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null,
  price numeric(10,2) not null,
  changed_at timestamptz not null default now(),
  foreign key (item_id, owner_id) references public.items(id, owner_id) on delete cascade
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index customers_search_idx on public.customers
  using gin ((name || ' ' || mobile || ' ' || address) gin_trgm_ops);
create index customers_owner_idx on public.customers (owner_id, name);

-- the customer's usual daily order
create table public.customer_items (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null,
  item_id uuid not null,
  qty numeric(8,3) not null check (qty > 0),
  primary key (customer_id, item_id),
  foreign key (customer_id, owner_id) references public.customers(id, owner_id) on delete cascade,
  foreign key (item_id, owner_id) references public.items(id, owner_id) on delete cascade
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null,
  period date not null check (extract(day from period) = 1),
  total numeric(12,2) not null default 0,
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  paid_on date,
  paid_mode text check (paid_mode in ('UPI','Cash','Bank')),
  paid_ref text,
  public_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  check ((status = 'paid') = (paid_on is not null)),
  foreign key (customer_id, owner_id) references public.customers(id, owner_id) on delete restrict
);
-- at most one open bill per customer per month
create unique index bills_one_open on public.bills (customer_id, period) where status = 'unpaid';
create index bills_owner_period_idx on public.bills (owner_id, period);

create table public.deliveries (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null,
  item_id uuid not null,
  day date not null,
  qty numeric(8,3) not null check (qty > 0),
  rate numeric(10,2) not null default 0,  -- price copied at entry time
  amount numeric(12,2) generated always as (round(qty * rate, 2)) stored,
  bill_id uuid,
  unique (customer_id, item_id, day),
  foreign key (customer_id, owner_id) references public.customers(id, owner_id) on delete restrict,
  foreign key (item_id, owner_id) references public.items(id, owner_id) on delete restrict,
  foreign key (bill_id, owner_id) references public.bills(id, owner_id)
);
create index deliveries_owner_day_idx on public.deliveries (owner_id, day);
create index deliveries_bill_idx on public.deliveries (bill_id);

-- "no delivery today": remembered so that "give usual order" does not add it back
create table public.day_skips (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null,
  day date not null,
  primary key (customer_id, day),
  foreign key (customer_id, owner_id) references public.customers(id, owner_id) on delete cascade
);
create index day_skips_owner_day_idx on public.day_skips (owner_id, day);

-- fill rate from the price list; lock rows that belong to a paid bill
create function public.delivery_guard() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' and old.bill_id is not null
     and exists (select 1 from bills where id = old.bill_id and status = 'paid') then
    raise exception 'This entry is part of a paid bill and cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'INSERT' then
    select price into new.rate from items where id = new.item_id;
  end if;
  return new;
end $$;
create trigger delivery_guard before insert or update or delete on public.deliveries
  for each row execute function public.delivery_guard();

-- keep unpaid bill totals correct (runs once per statement, so bulk billing stays fast)
create function public.delivery_retotal() returns trigger language plpgsql as $$
declare ids uuid[];
begin
  if tg_op = 'DELETE' then
    select array_agg(distinct bill_id) into ids from old_rows where bill_id is not null;
  else
    select array_agg(distinct bill_id) into ids from new_rows where bill_id is not null;
  end if;
  if ids is null then return null; end if;
  update bills set total = coalesce((select sum(amount) from deliveries where bill_id = bills.id), 0)
   where id = any(ids) and status = 'unpaid';
  if tg_op = 'DELETE' then  -- drop an open bill that no longer has any entry
    delete from bills where id = any(ids) and status = 'unpaid'
       and not exists (select 1 from deliveries where bill_id = bills.id);
  end if;
  return null;
end $$;
create trigger delivery_retotal_upd after update on public.deliveries
  referencing new table as new_rows for each statement execute function public.delivery_retotal();
create trigger delivery_retotal_del after delete on public.deliveries
  referencing old table as old_rows for each statement execute function public.delivery_retotal();

create function public.log_price() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into price_history(owner_id, item_id, price) values (new.owner_id, new.id, new.price);
  end if;
  return null;
end $$;
create trigger log_price after insert or update on public.items
  for each row execute function public.log_price();

-- new milkman: create profile and the default dairy items
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id) values (new.id);
  insert into items(owner_id, name, unit, price, step, sort) values
    (new.id,'Milk','L',60,0.5,1), (new.id,'Paneer','kg',400,0.25,2),
    (new.id,'Curd','kg',80,0.25,3), (new.id,'Chaach','L',30,0.5,4),
    (new.id,'Mava','kg',450,0.25,5), (new.id,'Ghee','kg',650,0.25,6);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- change a master price; optionally re-price unbilled entries from a date
create function public.set_item_price(p_item uuid, p_price numeric, p_from date default null)
returns int language plpgsql as $$
declare n int := 0;
begin
  update items set price = p_price where id = p_item;
  if not found then raise exception 'Item not found'; end if;
  if p_from is not null then
    update deliveries set rate = p_price
     where item_id = p_item and day >= p_from and bill_id is null;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

-- save one customer's whole day in a single transaction
create function public.save_day(p_customer uuid, p_day date, p_lines jsonb)
returns void language plpgsql as $$
begin
  delete from deliveries d
   where d.customer_id = p_customer and d.day = p_day
     and not exists (select 1 from jsonb_to_recordset(p_lines) x(item_id uuid, qty numeric)
                      where x.item_id = d.item_id and x.qty > 0);
  insert into deliveries(customer_id, item_id, day, qty)
  select p_customer, x.item_id, p_day, x.qty
    from jsonb_to_recordset(p_lines) x(item_id uuid, qty numeric)
   where x.qty > 0
     and not exists (select 1 from deliveries d where d.customer_id = p_customer
                      and d.day = p_day and d.item_id = x.item_id);
  update deliveries d set qty = x.qty
    from jsonb_to_recordset(p_lines) x(item_id uuid, qty numeric)
   where d.customer_id = p_customer and d.day = p_day
     and d.item_id = x.item_id and d.qty <> x.qty;
  if exists (select 1 from deliveries where customer_id = p_customer and day = p_day) then
    delete from day_skips where customer_id = p_customer and day = p_day;
  else
    insert into day_skips(customer_id, day) values (p_customer, p_day) on conflict do nothing;
  end if;
end $$;

-- one tap: give the usual order to every active customer who has no entry that day
create function public.fill_usual(p_day date) returns int language plpgsql as $$
declare n int;
begin
  with ins as (
    insert into deliveries(customer_id, item_id, day, qty)
    select ci.customer_id, ci.item_id, p_day, ci.qty
      from customer_items ci
      join customers c on c.id = ci.customer_id and c.active
      join items i on i.id = ci.item_id and i.active
     where not exists (select 1 from deliveries d
                        where d.customer_id = ci.customer_id and d.day = p_day)
       and not exists (select 1 from day_skips s
                        where s.customer_id = ci.customer_id and s.day = p_day)
    returning customer_id)
  select count(distinct customer_id) into n from ins;
  return n;
end $$;

-- create or refresh the month's bills (one customer, or everyone when null)
create function public.generate_bills(p_period date, p_customer uuid default null)
returns int language plpgsql as $$
declare n int;
  m date := date_trunc('month', p_period)::date;
  m_end date := (date_trunc('month', p_period) + interval '1 month')::date;
begin
  insert into bills(customer_id, period)
  select distinct customer_id, m from deliveries
   where day >= m and day < m_end and bill_id is null
     and (p_customer is null or customer_id = p_customer)
  on conflict (customer_id, period) where status = 'unpaid' do nothing;

  with upd as (
    update deliveries d set bill_id = b.id from bills b
     where b.customer_id = d.customer_id and b.period = m and b.status = 'unpaid'
       and d.day >= m and d.day < m_end and d.bill_id is null
       and (p_customer is null or d.customer_id = p_customer)
    returning d.customer_id)
  select count(distinct customer_id) into n from upd;
  return n;
end $$;

create function public.search_customers(p_q text default '')
returns table (id uuid, name text, mobile text, address text, active boolean, due numeric)
language sql stable as $$
  select c.id, c.name, c.mobile, c.address, c.active,
         coalesce((select sum(total) from bills b where b.customer_id = c.id and b.status = 'unpaid'), 0)
    from customers c
   where (c.name || ' ' || c.mobile || ' ' || c.address)
         ilike '%' || replace(replace(replace(trim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
   order by c.active desc, c.name
$$;

create function public.dashboard(p_today date) returns json language sql stable as $$
  select json_build_object(
    'customers', (select count(*) from customers where active),
    'today_sales', (select coalesce(sum(amount),0) from deliveries where day = p_today),
    'today_done', (select count(distinct customer_id) from deliveries where day = p_today),
    'month_sales', (select coalesce(sum(amount),0) from deliveries
                     where day >= date_trunc('month', p_today) and day < date_trunc('month', p_today) + interval '1 month'),
    'month_income', (select coalesce(sum(total),0) from bills
                     where paid_on >= date_trunc('month', p_today) and paid_on < date_trunc('month', p_today) + interval '1 month'),
    'pending', (select coalesce(sum(total),0) from bills where status = 'unpaid'),
    'today_items', (select coalesce(json_agg(t), '[]') from (
        select i.name, i.unit, sum(d.qty) qty from deliveries d join items i on i.id = d.item_id
         where d.day = p_today group by i.name, i.unit, i.sort order by i.sort) t))
$$;

-- sales = value delivered in the month; income = money received in the month
create function public.report_year(p_year int)
returns table (month int, sales numeric, income numeric, pending numeric)
language sql stable as $$
  select m,
    coalesce((select sum(amount) from deliveries
               where day >= make_date(p_year,m,1) and day < make_date(p_year,m,1) + interval '1 month'), 0),
    coalesce((select sum(total) from bills
               where paid_on >= make_date(p_year,m,1) and paid_on < make_date(p_year,m,1) + interval '1 month'), 0),
    coalesce((select sum(total) from bills where period = make_date(p_year,m,1) and status = 'unpaid'), 0)
  from generate_series(1,12) m order by m
$$;

create function public.report_items(p_period date)
returns table (name text, unit text, qty numeric, amount numeric)
language sql stable as $$
  select i.name, i.unit, sum(d.qty), sum(d.amount)
    from deliveries d join items i on i.id = d.item_id
   where d.day >= date_trunc('month', p_period) and d.day < date_trunc('month', p_period) + interval '1 month'
   group by i.name, i.unit, i.sort order by i.sort
$$;

-- what a customer sees from the WhatsApp link (no login; needs the secret token)
create function public.public_bill(p_token uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'business', p.business_name, 'phone', p.phone, 'upi_id', p.upi_id,
    'customer', c.name, 'period', b.period, 'total', b.total, 'status', b.status,
    'paid_on', b.paid_on, 'bill_no', upper(left(b.id::text, 8)),
    'lines', (select coalesce(json_agg(t), '[]') from (
        select i.name, i.unit, sum(d.qty) qty, d.rate, sum(d.amount) amount
          from deliveries d join items i on i.id = d.item_id where d.bill_id = b.id
         group by i.name, i.unit, i.sort, d.rate order by i.sort, d.rate) t),
    'days', (select coalesce(json_agg(t), '[]') from (
        select d.day, i.name, i.unit, d.qty, d.amount
          from deliveries d join items i on i.id = d.item_id
         where d.bill_id = b.id order by d.day, i.sort) t))
  from bills b
  join customers c on c.id = b.customer_id
  join profiles p on p.id = b.owner_id
  where b.public_token = p_token
$$;

-- security: every milkman sees only their own rows
alter table public.profiles enable row level security;
create policy own on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
do $$
declare t text;
begin
  foreach t in array array['items','price_history','customers','customer_items','bills','deliveries','day_skips'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own on public.%I for all to authenticated
                    using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
do $$
declare f text;
begin
  foreach f in array array['set_item_price(uuid,numeric,date)','save_day(uuid,date,jsonb)','fill_usual(date)',
    'generate_bills(date,uuid)','search_customers(text)','dashboard(date)','report_year(int)','report_items(date)',
    'public_bill(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.public_bill(uuid) to anon;
