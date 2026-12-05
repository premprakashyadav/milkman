# DoodhWala: milkman delivery and billing app

Ionic 9 + Angular 22 + Capacitor 9, Supabase (Postgres + login), Cloudflare Pages (hosting).

## Features
- Milkman login; each account sees only its own data
- Customers: name, mobile, address, usual daily order, search by name/mobile/address
- Daily delivery: steppers, one-tap "usual order for all", "no delivery" days
- Master price list: new entries use the new price; optionally re-price unbilled entries from a date
- Monthly bills, WhatsApp message with a bill page (UPI button, QR, day-wise detail)
- Mark paid (UPI / Cash / Bank), undo
- Reports: monthly sale, income, pending, item-wise sale, CSV export

## Setup (about 30 minutes)
Needs Node 24.15 or newer.

### 1. Database (Supabase)
1. Create a free project at supabase.com. Choose an India region (Mumbai) if offered.
2. SQL Editor > paste all of `supabase/schema.sql` > Run. Do this BEFORE registering in the app.
   Do not run `local-test-stub.sql` or `test.sql` there; they are for a local Postgres only.
3. Authentication settings: for a quick start, turn off "Confirm email".
4. Copy the Project URL and the anon / publishable key.

### 2. Configure
Edit `src/environment.ts`: `supabaseUrl`, `supabaseKey`, `appUrl` (your hosted address).
Never use the `service_role` or secret key in the app.

### 3. Run locally
    npm install
    npm start          # http://localhost:4200

### 4. Host free (Cloudflare Pages)
    npm run build
    npx wrangler pages deploy www/browser --project-name your-app-name

Or connect a GitHub repo: build command `npm run build`, output `www/browser`,
environment variable `NODE_VERSION=24.15.0`.
Then put the real address in `appUrl`, build and deploy again.

### 5. First use
Register, then (if the app is only for you) turn off new sign-ups in Supabase.
Open Settings and add business name and UPI ID. Check item prices (defaults are samples).
Add customers, enter deliveries, generate bills.

### 6. Android app
Needs Android Studio.

    npm run build
    npx cap add android     # first time only
    npm run cap:sync        # after every change
    npx cap open android    # then Build > APK

The WhatsApp bill link always opens the hosted site, so hosting is needed even for the APK.

## Payments: read this
- Payment is NOT detected automatically. Check your bank/UPI app, then tap "Mark paid".
- UPI apps may block or limit the "Pay with UPI app" button for a personal UPI ID.
  A merchant (business) UPI ID is recommended. QR and "Copy UPI ID" are fallbacks.
  Test with a small amount first.
- Anyone holding a bill link can see that bill (customer name, items, amount).
- Automatic confirmation needs a payment gateway (KYC, possible fees) and a server webhook.

## Free plan limits (checked December 2026, may change)
- Supabase free: 500 MB database; project pauses after a week of inactivity; no automatic backups.
  In a local test, 146,000 delivery rows (200 customers x 2 items x 1 year) used about 39 MB.
- Cloudflare Pages free: unlimited static requests, 500 builds a month.
- Back up regularly: `npx supabase db dump --db-url "<connection string>" -f backup.sql --data-only`

## How billing works
- The rate is copied onto each delivery when entered.
- Generating again adds new entries to the month's unpaid bill.
- Paid bills are locked. Later entries for that month go into a new bill.
- Bill total is for that bill only; older unpaid months are shown separately in the app.

## Tests
`supabase/test.sql` checks billing, price changes, locking and data isolation on a local Postgres:
run `local-test-stub.sql`, `schema.sql`, then `test.sql` on an empty database.

## Not included yet
Password reset screen, Hindi language, offline entry, partial/advance payments,
per-customer prices, delivery-boy logins.
