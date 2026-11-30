# Database Schema

The migration in `supabase/migrations/202611300001_phase0_phase1.sql` defines the Phase 0/1 foundation:

- Auth profiles
- Roles and permissions
- Role-permission assignments
- School settings
- Academic years
- Classes and sections
- Students and parents
- Student guardian relationships

The complete ERP schema is expected to be delivered as incremental migrations. Financial and academic history tables must remain append-oriented where possible.

Additional migrations add:

- Admissions, employees, subjects, teacher assignments, and academic history
- Timetables, classroom periods, attendance, corrections, leave, and assignments
- Grading, examinations, marks, and published results
- Fee structures, invoices, payments, gateway events, adjustments, refunds, and accounting
- Library, transport, notifications, and announcements
- Hostel, inventory, discipline, certificates, front office, payroll, school events, and public CMS
- Role/permission mappings, active-profile authorization, and secured administrative dashboard summary
- Admission pipeline RPCs with atomic application conversion and audit events
- Operational module permissions and RLS policies for academic setup, timetable management, attendance, exams, fees, staff, library, and transport
- Fee invoice items, fee-structure invoice generation, and permission-checked offline payment collection
- Library book-copy issue, renewal, return, borrower lookup, and circulation-history RPCs
- Transport driver and route-stop records, vehicle compliance dates, and atomic student route allocation
- Employee attendance and correction history
- Timetable conflict checks for teacher, classroom, and class-period collisions
- Configurable grading ranges plus marks and published-result change history
- Curriculum units and lesson plans, salary components/payments, leave review, personal notification preferences and delivery logs, role-targeted announcements, and permission-scoped operational reports
- Fee adjustments/refunds and append-only cashbook transactions, with report output including income, expense, and net totals
- Razorpay order records and signed-webhook confirmation RPC; the browser callback does not finalize payments
- School profile preferences and settings-gated account listing, invitation authorization, user-role changes, account activation, and role-permission administration

The migration-defined RPCs validate permissions server-side. Do not rely on client-side route guards as a substitute for RLS/RPC authorization. Apply unapplied migrations through `202611300009_settings_access_management.sql` in filename order. The workspace build does not verify SQL against the target Supabase project: test the migrations and `supabase/seed.sql` against a non-production Supabase project first. The demo seed requires an active Super Admin and does not create Auth users.

The invitation and Razorpay Edge Functions require deployment; Razorpay also requires server-side secrets. Online refunds and external email/SMS/WhatsApp notification delivery are not implemented. See [README.md](./README.md) for setup notes.
