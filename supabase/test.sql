-- Business-rule tests (local Postgres only). Any failure aborts the script.
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
do $$
declare c uuid; milk uuid; b uuid; tok uuid; v numeric; ok boolean;
begin
  assert (select count(*) from items) = 6, 'six default items';
  select id into milk from items where name='Milk';
  insert into customers(name,mobile,address) values ('Ravi','9876543210','Sector 4') returning id into c;
  insert into customer_items(customer_id,item_id,qty) values (c,milk,1);
  assert fill_usual('2026-11-01') = 1 and fill_usual('2026-11-01') = 0, 'fill usual is idempotent';
  perform save_day(c,'2026-11-02', jsonb_build_array(jsonb_build_object('item_id',milk,'qty',2)));
  perform set_item_price(milk, 64, '2026-11-02');
  assert (select sum(amount) from deliveries) = 60 + 128, 'price applies from date only';
  assert generate_bills('2026-11-15') = 1;
  select id, public_token into b, tok from bills;
  assert (select total from bills where id=b) = 188, 'bill total';
  perform save_day(c,'2026-11-02', jsonb_build_array(jsonb_build_object('item_id',milk,'qty',1)));
  assert (select total from bills where id=b) = 124, 'unpaid bill follows edits';
  perform set_item_price(milk, 70, '2026-11-01');
  assert (select total from bills where id=b) = 124, 'billed rows keep their rate';
  update bills set status='paid', paid_on='2026-12-02', paid_mode='UPI' where id=b;
  ok := false;
  begin perform save_day(c,'2026-11-01','[]'); exception when raise_exception then ok := true; end;
  assert ok, 'paid entries are locked';
  perform save_day(c,'2026-11-03', jsonb_build_array(jsonb_build_object('item_id',milk,'qty',1)));
  assert generate_bills('2026-11-01') = 1;
  assert (select count(*) from bills) = 2, 'late entry gets a new bill';
  assert (select sales from report_year(2026) where month=11) = 194;
  assert (select income from report_year(2026) where month=12) = 124;
  assert (select count(*) from search_customers('sector')) = 1 and (select count(*) from search_customers('%')) = 0;
  assert (public_bill(tok)->>'total')::numeric = 124;
  perform save_day(c,'2026-11-03','[]');
  assert (select count(*) from bills) = 1, 'empty open bill is removed';
  assert fill_usual('2026-11-03') = 0, 'a no-delivery day is not refilled';
  perform save_day(c,'2026-11-03', jsonb_build_array(jsonb_build_object('item_id',milk,'qty',1)));
  assert (select count(*) from day_skips) = 0, 'entry removes the skip';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
do $$ begin
  assert (select count(*) from customers) = 0 and (select count(*) from bills) = 0
     and (select count(*) from deliveries) = 0, 'other milkman sees nothing';
end $$;
reset role; set role anon;
do $$ declare ok boolean := false; begin
  begin perform 1 from customers; exception when insufficient_privilege then ok := true; end;
  assert ok, 'anon cannot read tables';
end $$;
reset role;
select 'ALL TESTS PASSED' as result;
