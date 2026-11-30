-- Academic operations
create table if not exists public.periods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_time time not null,
  end_time time not null,
  sort_order integer not null default 0,
  is_break boolean not null default false,
  constraint period_times check (end_time > start_time)
);

create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capacity integer check (capacity > 0),
  active boolean not null default true
);

create table if not exists public.timetables (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id),
  class_id uuid not null references public.classes(id),
  section_id uuid references public.sections(id),
  name text not null default 'Weekly timetable',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  timetable_id uuid not null references public.timetables(id) on delete cascade,
  period_id uuid not null references public.periods(id),
  weekday integer not null check (weekday between 1 and 7),
  subject_id uuid references public.subjects(id),
  employee_id uuid references public.employees(id),
  classroom_id uuid references public.classrooms(id),
  unique (timetable_id, period_id, weekday)
);

create table if not exists public.student_attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  academic_year_id uuid references public.academic_years(id),
  class_id uuid references public.classes(id),
  section_id uuid references public.sections(id),
  attendance_date date not null,
  session text not null default 'full_day',
  status text not null check (status in ('present','absent','late','half_day','excused','leave')),
  remarks text,
  marked_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (student_id, attendance_date, session)
);

create table if not exists public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.student_attendance(id) on delete cascade,
  previous_status text not null,
  new_status text not null,
  reason text,
  corrected_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  paid boolean not null default true,
  annual_balance integer
);

create table if not exists public.leave_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id),
  leave_type_id uuid not null references public.leave_types(id),
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending',
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint leave_dates check (end_date >= start_date)
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  instructions text,
  subject_id uuid references public.subjects(id),
  class_id uuid not null references public.classes(id),
  section_id uuid references public.sections(id),
  teacher_id uuid references public.employees(id),
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submission_text text,
  storage_path text,
  submitted_at timestamptz not null default now(),
  marks numeric(8,2),
  feedback text,
  unique (assignment_id, student_id)
);

-- Examinations
create table if not exists public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true
);

create table if not exists public.grade_scales (
  id uuid primary key default gen_random_uuid(),
  scheme_id uuid not null references public.grading_schemes(id) on delete cascade,
  grade text not null,
  minimum_percentage numeric(5,2) not null,
  maximum_percentage numeric(5,2) not null,
  grade_point numeric(4,2),
  check (maximum_percentage >= minimum_percentage)
);

create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  academic_year_id uuid references public.academic_years(id),
  start_date date,
  end_date date,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists public.exam_schedules (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  subject_id uuid not null references public.subjects(id),
  exam_date date not null,
  start_time time,
  end_time time,
  maximum_marks numeric(8,2) not null check (maximum_marks >= 0),
  passing_marks numeric(8,2) not null check (passing_marks >= 0)
);

create table if not exists public.student_marks (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.exam_schedules(id) on delete cascade,
  student_id uuid not null references public.students(id),
  obtained_marks numeric(8,2),
  status text not null default 'present' check (status in ('present','absent','exempt')),
  remarks text,
  entered_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  unique (schedule_id, student_id)
);

create table if not exists public.published_results (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id),
  student_id uuid not null references public.students(id),
  total_marks numeric(10,2),
  percentage numeric(6,2),
  grade text,
  pass_status boolean,
  published_by uuid references auth.users(id),
  published_at timestamptz not null default now(),
  unique (examination_id, student_id)
);

-- Finance
create table if not exists public.fee_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

create table if not exists public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  academic_year_id uuid references public.academic_years(id),
  class_id uuid references public.classes(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.fee_structure_items (
  id uuid primary key default gen_random_uuid(),
  fee_structure_id uuid not null references public.fee_structures(id) on delete cascade,
  category_id uuid not null references public.fee_categories(id),
  amount numeric(12,2) not null check (amount >= 0),
  due_date date,
  unique (fee_structure_id, category_id)
);

create table if not exists public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  student_id uuid not null references public.students(id),
  academic_year_id uuid references public.academic_years(id),
  due_date date,
  status text not null default 'unpaid',
  total_amount numeric(12,2) not null check (total_amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  invoice_id uuid not null references public.fee_invoices(id),
  amount numeric(12,2) not null check (amount > 0),
  method text not null,
  reference text,
  status text not null default 'pending',
  collected_by uuid references auth.users(id),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_gateway_orders (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments(id),
  gateway text not null,
  gateway_order_id text not null unique,
  amount numeric(12,2) not null,
  status text not null default 'created',
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  gateway text not null,
  event_id text not null,
  payload jsonb not null,
  signature_valid boolean not null default false,
  processed_at timestamptz,
  unique (gateway, event_id)
);

create table if not exists public.fee_adjustments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices(id),
  amount numeric(12,2) not null,
  reason text not null,
  approved_by uuid references auth.users(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.fee_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  amount numeric(12,2) not null check (amount > 0),
  reason text not null,
  status text not null default 'pending',
  approved_by uuid references auth.users(id),
  processed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_type text not null,
  opening_balance numeric(14,2) not null default 0
);

create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  transaction_type text not null check (transaction_type in ('income','expense')),
  amount numeric(14,2) not null check (amount > 0),
  description text,
  transaction_date date not null,
  reference text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- Library and transport
create table if not exists public.book_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  isbn text,
  author text,
  publisher text,
  category_id uuid references public.book_categories(id),
  edition text,
  shelf_location text,
  total_copies integer not null default 1 check (total_copies >= 0)
);

create table if not exists public.book_copies (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  copy_code text not null unique,
  available boolean not null default true
);

create table if not exists public.book_issues (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid not null references public.book_copies(id),
  borrower_id uuid not null references auth.users(id),
  issued_at timestamptz not null default now(),
  due_at timestamptz not null,
  returned_at timestamptz,
  fine_amount numeric(10,2) not null default 0
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  registration_number text not null unique,
  vehicle_type text,
  seating_capacity integer check (seating_capacity > 0),
  active boolean not null default true
);

create table if not exists public.transport_routes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  vehicle_id uuid references public.vehicles(id),
  fee numeric(10,2) not null default 0
);

create table if not exists public.student_transport_assignments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  route_id uuid not null references public.transport_routes(id),
  pickup_stop text,
  drop_stop text,
  active boolean not null default true,
  unique (student_id, route_id)
);

-- Communication
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  type text not null default 'general',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  publish_at timestamptz,
  expires_at timestamptz,
  published boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.periods enable row level security;
alter table public.classrooms enable row level security;
alter table public.timetables enable row level security;
alter table public.timetable_entries enable row level security;
alter table public.student_attendance enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.leave_types enable row level security;
alter table public.leave_applications enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.grading_schemes enable row level security;
alter table public.grade_scales enable row level security;
alter table public.examinations enable row level security;
alter table public.exam_schedules enable row level security;
alter table public.student_marks enable row level security;
alter table public.published_results enable row level security;
alter table public.fee_categories enable row level security;
alter table public.fee_structures enable row level security;
alter table public.fee_structure_items enable row level security;
alter table public.fee_invoices enable row level security;
alter table public.payments enable row level security;
alter table public.payment_gateway_orders enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.fee_adjustments enable row level security;
alter table public.fee_refunds enable row level security;
alter table public.accounts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.book_categories enable row level security;
alter table public.books enable row level security;
alter table public.book_copies enable row level security;
alter table public.book_issues enable row level security;
alter table public.vehicles enable row level security;
alter table public.transport_routes enable row level security;
alter table public.student_transport_assignments enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;

drop policy if exists "authenticated read periods" on public.periods;
create policy "authenticated read periods" on public.periods for select using (auth.uid() is not null);
drop policy if exists "authenticated read classrooms" on public.classrooms;
create policy "authenticated read classrooms" on public.classrooms for select using (auth.uid() is not null);
drop policy if exists "authorized manage timetables" on public.timetables;
create policy "authorized manage timetables" on public.timetables for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
drop policy if exists "authorized read timetables" on public.timetables;
create policy "authorized read timetables" on public.timetables for select using (auth.uid() is not null);
drop policy if exists "authorized manage timetable entries" on public.timetable_entries;
create policy "authorized manage timetable entries" on public.timetable_entries for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "read own or authorized attendance" on public.student_attendance;
create policy "read own or authorized attendance" on public.student_attendance for select using (
  marked_by::text = auth.uid()::text
  or exists (
    select 1 from public.students s
    where s.id::text = student_attendance.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
  or exists (
    select 1 from public.student_guardians sg
    join public.parents p on p.id::text = sg.parent_id::text
    where sg.student_id::text = student_attendance.student_id::text
      and p.profile_id::text = auth.uid()::text
  )
  or public.has_permission('attendance.view')
);
drop policy if exists "authorized mark attendance" on public.student_attendance;
create policy "authorized mark attendance" on public.student_attendance for insert
  with check (public.has_permission('attendance.mark'));
drop policy if exists "authorized correct attendance" on public.student_attendance;
create policy "authorized correct attendance" on public.student_attendance for update
  using (public.has_permission('attendance.mark')) with check (public.has_permission('attendance.mark'));

drop policy if exists "own or authorized leave" on public.leave_applications;
create policy "own or authorized leave" on public.leave_applications for select using (
  applicant_id::text = auth.uid()::text or public.has_permission('students.view')
);
drop policy if exists "create own leave" on public.leave_applications;
create policy "create own leave" on public.leave_applications for insert with check (applicant_id::text = auth.uid()::text);

drop policy if exists "read assignments" on public.assignments;
create policy "read assignments" on public.assignments for select using (auth.uid() is not null);
drop policy if exists "manage assignments" on public.assignments;
create policy "manage assignments" on public.assignments for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
drop policy if exists "read own submissions" on public.assignment_submissions;
create policy "read own submissions" on public.assignment_submissions for select using (
  exists (
    select 1 from public.students s
    where s.id::text = assignment_submissions.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
  or public.has_permission('students.view')
);
drop policy if exists "submit own assignment" on public.assignment_submissions;
create policy "submit own assignment" on public.assignment_submissions for insert with check (
  exists (
    select 1 from public.students s
    where s.id::text = assignment_submissions.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
);

drop policy if exists "authenticated read grading" on public.grading_schemes;
create policy "authenticated read grading" on public.grading_schemes for select using (auth.uid() is not null);
drop policy if exists "authenticated read grade scales" on public.grade_scales;
create policy "authenticated read grade scales" on public.grade_scales for select using (auth.uid() is not null);
drop policy if exists "authorized manage examinations" on public.examinations;
create policy "authorized manage examinations" on public.examinations for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
drop policy if exists "read exam schedules" on public.exam_schedules;
create policy "read exam schedules" on public.exam_schedules for select using (auth.uid() is not null);
drop policy if exists "manage exam schedules" on public.exam_schedules;
create policy "manage exam schedules" on public.exam_schedules for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
drop policy if exists "read own or authorized marks" on public.student_marks;
create policy "read own or authorized marks" on public.student_marks for select using (
  public.has_permission('students.view')
  or exists (
    select 1 from public.students s
    where s.id::text = student_marks.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
);
drop policy if exists "manage authorized marks" on public.student_marks;
create policy "manage authorized marks" on public.student_marks for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
drop policy if exists "read published results" on public.published_results;
create policy "read published results" on public.published_results for select using (
  exists (
    select 1 from public.students s
    where s.id::text = published_results.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
  or exists (
    select 1 from public.student_guardians sg
    join public.parents p on p.id::text = sg.parent_id::text
    where sg.student_id::text = published_results.student_id::text
      and p.profile_id::text = auth.uid()::text
  )
  or public.has_permission('students.view')
);

drop policy if exists "authorized read fees" on public.fee_invoices;
create policy "authorized read fees" on public.fee_invoices for select using (
  public.has_permission('fees.collect')
  or exists (
    select 1 from public.students s
    where s.id::text = fee_invoices.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
  or exists (
    select 1 from public.student_guardians sg
    join public.parents p on p.id::text = sg.parent_id::text
    where sg.student_id::text = fee_invoices.student_id::text
      and p.profile_id::text = auth.uid()::text
  )
);
drop policy if exists "accountants manage invoices" on public.fee_invoices;
create policy "accountants manage invoices" on public.fee_invoices for all using (public.has_permission('fees.collect')) with check (public.has_permission('fees.collect'));
drop policy if exists "authorized read payments" on public.payments;
create policy "authorized read payments" on public.payments for select using (public.has_permission('fees.collect'));
drop policy if exists "accountants collect payments" on public.payments;
create policy "accountants collect payments" on public.payments for insert with check (public.has_permission('fees.collect'));
drop policy if exists "authorized refunds" on public.fee_refunds;
create policy "authorized refunds" on public.fee_refunds for all using (public.has_permission('fees.refund')) with check (public.has_permission('fees.refund'));

drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications for select using (user_id::text = auth.uid()::text);
drop policy if exists "authenticated read announcements" on public.announcements;
create policy "authenticated read announcements" on public.announcements for select using (published and (publish_at is null or publish_at <= now()) and (expires_at is null or expires_at >= now()));
drop policy if exists "authorized manage announcements" on public.announcements;
create policy "authorized manage announcements" on public.announcements for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));

create or replace function public.process_offline_fee_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_invoice public.fee_invoices%rowtype;
  v_payment_id uuid;
  v_receipt text;
begin
  if not public.has_permission('fees.collect') then
    raise exception 'permission denied';
  end if;
  select * into v_invoice from public.fee_invoices where id = p_invoice_id for update;
  if not found then raise exception 'invoice not found'; end if;
  if p_amount <= 0 or p_amount > (v_invoice.total_amount - v_invoice.paid_amount) then
    raise exception 'invalid payment amount';
  end if;
  v_receipt := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  insert into public.payments (receipt_number, invoice_id, amount, method, reference, status, collected_by, paid_at)
  values (v_receipt, p_invoice_id, p_amount, p_method, p_reference, 'completed', auth.uid(), now())
  returning id into v_payment_id;
  update public.fee_invoices
  set paid_amount = paid_amount + p_amount,
      status = case when paid_amount + p_amount >= total_amount then 'paid' else 'part_paid' end,
      updated_at = now()
  where id = p_invoice_id;
  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'offline_fee_collected', 'payments', v_payment_id::text, jsonb_build_object('amount',p_amount,'method',p_method));
  return v_payment_id;
end;
$$;
