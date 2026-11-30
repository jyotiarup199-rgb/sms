# North Valley Academy School ERP

React, TypeScript, Vite, Tailwind CSS, and Supabase-based school management application.

## Local preview

```powershell
npm install
npm run dev
```

Open `http://localhost:5173/` for the public website or `http://localhost:5173/login` to sign in.

## Supabase setup

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Apply every migration in `supabase/migrations` in filename order, through `202611300009_settings_access_management.sql`. Check Supabase migration history first and apply only migrations that have not already run.
3. Create the initial user in Supabase **Authentication → Users**.
4. Assign the initial Super Admin role from the Supabase SQL Editor:

```sql
insert into public.user_roles (user_id, role_id)
select u.id, r.id
from auth.users u
cross join public.roles r
where lower(u.email) = lower('your-admin-email@example.com')
  and r.name = 'Super Admin'
on conflict do nothing;
```

The admin identity is the email/password created in Supabase Auth; the application does not ship with default credentials. Never put a Supabase service-role key in a `VITE_` variable or browser code.

Migrations 008–009 add curriculum/lesson planning, payroll and leave workflows, in-app notifications, role-scoped reports, append-only accounting, fee adjustments/refunds, school configuration, and account/role/permission administration. SQL migrations and demo data have not been applied to your Supabase project by this repository setup.

### Demo data

After migrations 001–009 and the initial Super Admin assignment, run `supabase/seed.sql` in the Supabase SQL Editor. It inserts idempotent demo records; it does not create Auth accounts or passwords. To link the family-fees portal, create `demo.parent@northvalley.example` in Supabase Auth **before** running the seed. Never use demo identities or sample data in production.

### Optional Razorpay checkout

Deploy `invite-user`, `create-payment-order`, and `payment-webhook` as Supabase Edge Functions. Configure `APP_ALLOWED_ORIGINS` (comma-separated exact origins); also configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` for payments. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Add the app’s `/login` URL to Supabase Auth’s allowed redirect URLs for invitation emails. Configure the Razorpay webhook URL to the deployed `payment-webhook` function and subscribe to `payment.captured` and `order.paid`. Do not put secret keys in frontend environment variables. Until deployed and verified, invitations and online payments are unavailable; gateway refunds are not implemented.

## Validation

```powershell
npm run build
npm run lint
```

See [DEPLOYMENT.md](./DEPLOYMENT.md), [SECURITY.md](./SECURITY.md), [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md), and [PROJECT_STATUS.md](./PROJECT_STATUS.md) for deployment and implementation status.
