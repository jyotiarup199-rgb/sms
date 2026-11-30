insert into public.permissions (key, description) values
  ('curriculum.manage', 'Manage curriculum and lesson plans'),
  ('notifications.view', 'View and manage personal notifications'),
  ('notifications.manage', 'Manage school notices and notifications'),
  ('accounting.manage', 'Manage accounting records'),
  ('documents.generate', 'Generate official school documents')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where (r.name = 'Super Admin' and p.key in ('curriculum.manage','notifications.manage','accounting.manage','documents.generate'))
   or (r.name in ('Principal','Vice Principal','Academic Admin') and p.key in ('curriculum.manage','notifications.manage','documents.generate'))
   or (r.name in ('Teacher','Class Teacher') and p.key = 'curriculum.manage')
   or (r.name in ('Accountant','HR Manager') and p.key in ('accounting.manage','documents.generate'))
   or (r.name in ('Receptionist','Admission Officer') and p.key in ('notifications.manage','documents.generate'))
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where p.key = 'notifications.view'
on conflict do nothing;

create table if not exists public.curriculum_units (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  title text not null,
  description text,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (academic_year_id, class_id, subject_id, sort_order)
);

create table if not exists public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  curriculum_unit_id uuid references public.curriculum_units(id) on delete set null,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  section_id uuid references public.sections(id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_id uuid references public.employees(id) on delete set null,
  title text not null,
  learning_objectives text,
  planned_date date not null,
  completed_at timestamptz,
  completion_notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.salary_structures
  add column if not exists allowance_amount numeric(12,2) not null default 0 check (allowance_amount >= 0),
  add column if not exists deduction_amount numeric(12,2) not null default 0 check (deduction_amount >= 0);

create table if not exists public.salary_components (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  component_name text not null,
  component_type text not null check (component_type in ('allowance','deduction')),
  amount numeric(12,2) not null check (amount >= 0),
  effective_from date not null default current_date,
  effective_to date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);

alter table public.payslips
  add column if not exists allowance_amount numeric(12,2) not null default 0,
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid'));

create table if not exists public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  payslip_id uuid not null unique references public.payslips(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('bank_transfer','cash','cheque')),
  reference text,
  paid_at timestamptz not null default now(),
  processed_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.leave_applications
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_remarks text;

alter table public.announcements
  add column if not exists target_roles text[] not null default '{}';

create table if not exists public.notification_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  sms_enabled boolean not null default false,
  whatsapp_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, event_type)
);

create table if not exists public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  channel text not null check (channel in ('in_app','email','sms','whatsapp')),
  status text not null check (status in ('delivered','pending','failed','not_configured')),
  provider text,
  error_message text,
  attempted_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (notification_id, channel)
);

create table if not exists public.fee_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices(id) on delete restrict,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

alter table public.curriculum_units enable row level security;
alter table public.lesson_plans enable row level security;
alter table public.salary_components enable row level security;
alter table public.salary_payments enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_delivery_logs enable row level security;
alter table public.fee_invoice_items enable row level security;
alter table public.fee_adjustments enable row level security;
alter table public.accounts enable row level security;
alter table public.financial_transactions enable row level security;

drop policy if exists "manage curriculum units" on public.curriculum_units;
drop policy if exists "read curriculum units" on public.curriculum_units;
create policy "read curriculum units" on public.curriculum_units for select
  using (public.has_permission('curriculum.manage'));
drop policy if exists "insert curriculum units" on public.curriculum_units;
create policy "insert curriculum units" on public.curriculum_units for insert
  with check (public.has_permission('curriculum.manage'));
drop policy if exists "read lesson plans" on public.lesson_plans;
create policy "read lesson plans" on public.lesson_plans for select
  using (public.has_permission('curriculum.manage') or public.has_permission('assignments.manage'));
drop policy if exists "manage lesson plans" on public.lesson_plans;
drop policy if exists "insert lesson plans" on public.lesson_plans;
create policy "insert lesson plans" on public.lesson_plans for insert
  with check (public.has_permission('curriculum.manage') or public.has_permission('assignments.manage'));
drop policy if exists "update lesson completion" on public.lesson_plans;
create policy "update lesson completion" on public.lesson_plans for update
  using (public.has_permission('curriculum.manage') or public.has_permission('assignments.manage'))
  with check (public.has_permission('curriculum.manage') or public.has_permission('assignments.manage'));

drop policy if exists "manage assignments" on public.assignments;
create policy "manage assignments" on public.assignments for all
  using (public.has_permission('assignments.manage') or public.has_permission('academics.manage'))
  with check (public.has_permission('assignments.manage') or public.has_permission('academics.manage'));

drop policy if exists "read salary structures" on public.salary_structures;
create policy "read salary structures" on public.salary_structures for select
  using (public.has_permission('payroll.manage'));
drop policy if exists "manage salary structures" on public.salary_structures;
drop policy if exists "read salary components" on public.salary_components;
create policy "read salary components" on public.salary_components for select
  using (public.has_permission('payroll.manage'));
drop policy if exists "manage salary components" on public.salary_components;
drop policy if exists "insert salary components" on public.salary_components;
create policy "insert salary components" on public.salary_components for insert
  with check (public.has_permission('payroll.manage'));
drop policy if exists "manage payroll runs" on public.payroll_runs;
drop policy if exists "read payroll runs" on public.payroll_runs;
create policy "read payroll runs" on public.payroll_runs for select
  using (public.has_permission('payroll.manage'));
drop policy if exists "manage payslips" on public.payslips;
drop policy if exists "read payslips" on public.payslips;
create policy "read payslips" on public.payslips for select
  using (public.has_permission('payroll.manage'));
drop policy if exists "read salary payments" on public.salary_payments;
create policy "read salary payments" on public.salary_payments for select
  using (public.has_permission('payroll.manage'));
drop policy if exists "manage salary payments" on public.salary_payments;

drop policy if exists "own or authorized leave" on public.leave_applications;
create policy "own or authorized leave" on public.leave_applications for select
  using (applicant_id = auth.uid() or public.has_permission('staff.manage') or public.has_permission('payroll.manage'));
drop policy if exists "submit own leave" on public.leave_applications;
create policy "submit own leave" on public.leave_applications for insert
  with check (applicant_id = auth.uid());
drop policy if exists "review leave" on public.leave_applications;
drop policy if exists "read leave types" on public.leave_types;
create policy "read leave types" on public.leave_types for select using (auth.uid() is not null);
drop policy if exists "manage leave types" on public.leave_types;
create policy "manage leave types" on public.leave_types for all
  using (public.has_permission('staff.manage')) with check (public.has_permission('staff.manage'));

drop policy if exists "own notification preferences" on public.notification_preferences;
create policy "own notification preferences" on public.notification_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "read notification delivery logs" on public.notification_delivery_logs;
create policy "read notification delivery logs" on public.notification_delivery_logs for select
  using (public.has_permission('notifications.manage') or exists (
    select 1 from public.notifications n where n.id = notification_delivery_logs.notification_id and n.user_id = auth.uid()
  ));
drop policy if exists "update own notifications" on public.notifications;
drop policy if exists "manage announcements" on public.announcements;
drop policy if exists "authorized manage announcements" on public.announcements;
drop policy if exists "authenticated read announcements" on public.announcements;
drop policy if exists "read targeted announcements" on public.announcements;
create policy "manage announcements" on public.announcements for all
  using (public.has_permission('notifications.manage') or public.has_permission('settings.manage'))
  with check (public.has_permission('notifications.manage') or public.has_permission('settings.manage'));
create policy "read targeted announcements" on public.announcements for select
  using (
    auth.uid() is not null
    and published and (publish_at is null or publish_at <= now()) and (expires_at is null or expires_at >= now())
    and (
      cardinality(target_roles) = 0
      or public.has_permission('notifications.manage')
      or exists (
        select 1 from public.user_roles ur
        join public.roles r on r.id = ur.role_id
        where ur.user_id = auth.uid() and r.name = any (announcements.target_roles)
      )
    )
  );

drop policy if exists "manage fee adjustments" on public.fee_adjustments;
drop policy if exists "read fee adjustments" on public.fee_adjustments;
create policy "read fee adjustments" on public.fee_adjustments for select
  using (public.has_permission('fees.collect'));
drop policy if exists "manage financial transactions" on public.financial_transactions;
drop policy if exists "read financial transactions" on public.financial_transactions;
create policy "read financial transactions" on public.financial_transactions for select
  using (public.has_permission('accounting.manage'));
drop policy if exists "insert financial transactions" on public.financial_transactions;
create policy "insert financial transactions" on public.financial_transactions for insert
  with check (public.has_permission('accounting.manage'));
drop policy if exists "manage accounts" on public.accounts;
drop policy if exists "read accounts" on public.accounts;
create policy "read accounts" on public.accounts for select
  using (public.has_permission('accounting.manage'));
drop policy if exists "insert accounts" on public.accounts;
create policy "insert accounts" on public.accounts for insert
  with check (public.has_permission('accounting.manage'));
drop policy if exists "read invoice items" on public.fee_invoice_items;
create policy "read invoice items" on public.fee_invoice_items for select
  using (public.has_permission('fees.collect') or exists (
    select 1 from public.fee_invoices fi
    join public.students st on st.id::text = fi.student_id::text
    where fi.id::text = fee_invoice_items.invoice_id::text
      and st.profile_id::text = auth.uid()::text
  ));
drop policy if exists "accountants manage invoices" on public.fee_invoices;
drop policy if exists "accountants collect payments" on public.payments;
drop policy if exists "authorized refunds" on public.fee_refunds;
drop policy if exists "authorized read refunds" on public.fee_refunds;
create policy "authorized read refunds" on public.fee_refunds for select
  using (public.has_permission('fees.refund'));
drop policy if exists "manage invoice items" on public.fee_invoice_items;
drop policy if exists "authorized read payments" on public.payments;
create policy "authorized read payments" on public.payments for select
  using (
    public.has_permission('fees.collect')
    or exists (
      select 1 from public.fee_invoices fi
      join public.students st on st.id = fi.student_id
      where fi.id = payments.invoice_id and st.profile_id = auth.uid()
    )
    or exists (
      select 1 from public.fee_invoices fi
      join public.student_guardians sg on sg.student_id = fi.student_id
      join public.parents p on p.id = sg.parent_id
      where fi.id = payments.invoice_id and p.profile_id = auth.uid()
    )
  );
drop policy if exists "read own gateway orders" on public.payment_gateway_orders;
create policy "read own gateway orders" on public.payment_gateway_orders for select
  using (
    public.has_permission('fees.collect')
    or exists (
      select 1 from public.payments p
      join public.fee_invoices fi on fi.id = p.invoice_id
      join public.students st on st.id = fi.student_id
      where p.id = payment_gateway_orders.payment_id and st.profile_id = auth.uid()
    )
    or exists (
      select 1 from public.payments p
      join public.fee_invoices fi on fi.id = p.invoice_id
      join public.student_guardians sg on sg.student_id = fi.student_id
      join public.parents g on g.id = sg.parent_id
      where p.id = payment_gateway_orders.payment_id and g.profile_id = auth.uid()
    )
  );

create or replace function public.calculate_payroll_run(p_period_start date, p_period_end date)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_run_id uuid;
  v_status text;
  v_count integer;
begin
  if auth.uid() is null or not public.has_permission('payroll.manage') then
    raise exception 'permission denied';
  end if;
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'payroll period is invalid';
  end if;

  insert into public.payroll_runs(period_start, period_end, status)
  values (p_period_start, p_period_end, 'draft')
  on conflict (period_start, period_end) do update set period_end = excluded.period_end
  returning id, status into v_run_id, v_status;
  if v_status <> 'draft' then raise exception 'only draft payroll runs can be recalculated'; end if;
  delete from public.payslips where payroll_run_id = v_run_id;

  insert into public.payslips(payroll_run_id, employee_id, gross_amount, deductions, net_amount, allowance_amount)
  select v_run_id,
         active_salary.employee_id,
         active_salary.base_salary + active_salary.allowance_amount + components.allowances,
         active_salary.deduction_amount + components.deductions,
         greatest(active_salary.base_salary + active_salary.allowance_amount + components.allowances
           - active_salary.deduction_amount - components.deductions, 0),
         active_salary.allowance_amount + components.allowances
  from (
    select distinct on (ss.employee_id)
      ss.employee_id, ss.base_salary, ss.allowance_amount, ss.deduction_amount
    from public.salary_structures ss
    join public.employees e on e.id = ss.employee_id and e.employment_status = 'active'
    where ss.active and ss.effective_from <= p_period_end
      and (ss.effective_to is null or ss.effective_to >= p_period_start)
    order by ss.employee_id, ss.effective_from desc
  ) active_salary
  cross join lateral (
    select coalesce(sum(sc.amount) filter (where sc.component_type = 'allowance'), 0) as allowances,
           coalesce(sum(sc.amount) filter (where sc.component_type = 'deduction'), 0) as deductions
    from public.salary_components sc
    where sc.employee_id = active_salary.employee_id and sc.active
      and sc.effective_from <= p_period_end
      and (sc.effective_to is null or sc.effective_to >= p_period_start)
  ) components;

  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'no active employees have an effective salary structure'; end if;
  return v_run_id;
end;
$$;

create or replace function public.save_salary_structure(
  p_employee_id uuid,
  p_base_salary numeric,
  p_allowance_amount numeric,
  p_deduction_amount numeric,
  p_effective_from date
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_structure_id uuid;
begin
  if auth.uid() is null or not public.has_permission('payroll.manage') then
    raise exception 'permission denied';
  end if;
  if p_base_salary is null or p_base_salary < 0
    or p_allowance_amount is null or p_allowance_amount < 0
    or p_deduction_amount is null or p_deduction_amount < 0
    or p_effective_from is null then
    raise exception 'salary amounts and effective date are invalid';
  end if;
  if not exists (select 1 from public.employees where id = p_employee_id and employment_status = 'active') then
    raise exception 'active employee not found';
  end if;
  if exists (
    select 1 from public.salary_structures
    where employee_id = p_employee_id and active and effective_from > p_effective_from
  ) then raise exception 'a later effective salary already exists; update that period first'; end if;

  perform pg_advisory_xact_lock(hashtext(p_employee_id::text));
  select id into v_structure_id
  from public.salary_structures
  where employee_id = p_employee_id and effective_from = p_effective_from
  order by id desc limit 1 for update;
  if found then
    update public.salary_structures
    set base_salary = p_base_salary, allowance_amount = p_allowance_amount,
        deduction_amount = p_deduction_amount, active = true, effective_to = null
    where id = v_structure_id;
  else
    update public.salary_structures
    set active = false, effective_to = p_effective_from - 1
    where employee_id = p_employee_id and active and effective_to is null
      and effective_from < p_effective_from;
    insert into public.salary_structures(employee_id, base_salary, allowance_amount, deduction_amount, effective_from, active)
    values (p_employee_id, p_base_salary, p_allowance_amount, p_deduction_amount, p_effective_from, true)
    returning id into v_structure_id;
  end if;
  return v_structure_id;
end;
$$;

create or replace function public.approve_payroll_run(p_run_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('payroll.manage') then
    raise exception 'permission denied';
  end if;
  update public.payroll_runs
  set status = 'approved', approved_by = auth.uid()
  where id = p_run_id and status = 'draft'
    and exists (select 1 from public.payslips where payroll_run_id = p_run_id);
  if not found then raise exception 'draft payroll run with payslips not found'; end if;
end;
$$;

create or replace function public.record_salary_payment(
  p_payslip_id uuid,
  p_method text,
  p_reference text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_payment_id uuid;
  v_run_id uuid;
begin
  if auth.uid() is null or not public.has_permission('payroll.manage') then
    raise exception 'permission denied';
  end if;
  if p_method not in ('bank_transfer','cash','cheque') or length(coalesce(p_reference, '')) > 100 then
    raise exception 'invalid salary payment details';
  end if;
  select ps.payroll_run_id into v_run_id
  from public.payslips ps join public.payroll_runs pr on pr.id = ps.payroll_run_id
  where ps.id = p_payslip_id and pr.status in ('approved','paid') and ps.payment_status = 'unpaid'
  for update of ps;
  if not found then raise exception 'approved unpaid payslip not found'; end if;

  insert into public.salary_payments(payslip_id, amount, method, reference, processed_by)
  select ps.id, ps.net_amount, p_method, nullif(trim(p_reference), ''), auth.uid()
  from public.payslips ps where ps.id = p_payslip_id
  returning id into v_payment_id;
  update public.payslips set payment_status = 'paid' where id = p_payslip_id;
  update public.payroll_runs pr set status = 'paid'
  where pr.id = v_run_id
    and not exists (select 1 from public.payslips ps where ps.payroll_run_id = v_run_id and ps.payment_status <> 'paid');
  return v_payment_id;
end;
$$;

create or replace function public.review_leave_application(
  p_application_id uuid,
  p_decision text,
  p_remarks text default null
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not (public.has_permission('staff.manage') or public.has_permission('payroll.manage')) then
    raise exception 'permission denied';
  end if;
  if p_decision not in ('approved','rejected') or length(coalesce(p_remarks, '')) > 500 then
    raise exception 'invalid leave decision';
  end if;
  update public.leave_applications
  set status = p_decision, approved_by = auth.uid(), reviewed_at = now(), review_remarks = nullif(trim(p_remarks), '')
  where id = p_application_id and status = 'pending';
  if not found then raise exception 'pending leave application not found'; end if;
end;
$$;

create or replace function public.process_fee_adjustment(
  p_invoice_id uuid,
  p_amount numeric,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_invoice public.fee_invoices%rowtype;
  v_adjustment_id uuid;
begin
  if auth.uid() is null or not public.has_permission('fees.collect') then
    raise exception 'permission denied';
  end if;
  if p_amount is null or p_amount = 0 or p_reason is null or length(trim(p_reason)) = 0 or length(p_reason) > 500 then
    raise exception 'a non-zero adjustment and reason are required';
  end if;
  select * into v_invoice from public.fee_invoices where id = p_invoice_id for update;
  if not found then raise exception 'invoice not found'; end if;
  if v_invoice.total_amount + p_amount < v_invoice.paid_amount or v_invoice.total_amount + p_amount <= 0 then
    raise exception 'adjustment cannot reduce the invoice below the amount already paid';
  end if;
  insert into public.fee_adjustments(invoice_id, amount, reason, approved_by, created_by)
  values (p_invoice_id, p_amount, trim(p_reason), auth.uid(), auth.uid())
  returning id into v_adjustment_id;
  update public.fee_invoices
  set total_amount = total_amount + p_amount,
      status = case when total_amount + p_amount = paid_amount then 'paid'
                    when paid_amount > 0 then 'part_paid' else 'unpaid' end,
      updated_at = now()
  where id = p_invoice_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'fee_invoice_adjusted', 'fee_invoices', p_invoice_id::text,
    jsonb_build_object('adjustment_id', v_adjustment_id, 'amount', p_amount, 'reason', trim(p_reason)));
  return v_adjustment_id;
end;
$$;

create or replace function public.process_fee_refund(
  p_payment_id uuid,
  p_amount numeric,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_invoice public.fee_invoices%rowtype;
  v_refunded numeric(12,2);
  v_refund_id uuid;
begin
  if auth.uid() is null or not public.has_permission('fees.refund') then
    raise exception 'permission denied';
  end if;
  if p_amount is null or p_amount <= 0 or p_reason is null or length(trim(p_reason)) = 0 or length(p_reason) > 500 then
    raise exception 'a positive refund and reason are required';
  end if;
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found or v_payment.status <> 'completed' then raise exception 'completed payment not found'; end if;
  if v_payment.method = 'online' then
    raise exception 'online refunds must be initiated through the configured payment gateway';
  end if;
  select * into v_invoice from public.fee_invoices where id = v_payment.invoice_id for update;
  select coalesce(sum(amount), 0) into v_refunded
  from public.fee_refunds where payment_id = p_payment_id and status = 'completed';
  if p_amount > v_payment.amount - v_refunded or p_amount > v_invoice.paid_amount then
    raise exception 'refund exceeds the refundable payment balance';
  end if;
  insert into public.fee_refunds(payment_id, amount, reason, status, approved_by, processed_by)
  values (p_payment_id, p_amount, trim(p_reason), 'completed', auth.uid(), auth.uid())
  returning id into v_refund_id;
  update public.fee_invoices
  set paid_amount = paid_amount - p_amount,
      status = case when paid_amount - p_amount >= total_amount then 'paid'
                    when paid_amount - p_amount > 0 then 'part_paid' else 'unpaid' end,
      updated_at = now()
  where id = v_invoice.id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'fee_payment_refunded', 'fee_refunds', v_refund_id::text,
    jsonb_build_object('payment_id', p_payment_id, 'amount', p_amount, 'reason', trim(p_reason)));
  return v_refund_id;
end;
$$;

create or replace function public.create_online_fee_payment(p_invoice_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_invoice public.fee_invoices%rowtype;
  v_payment_id uuid;
  v_amount numeric(12,2);
  v_balance numeric(12,2);
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into v_invoice from public.fee_invoices where id = p_invoice_id for update;
  if not found or v_invoice.status = 'cancelled' then raise exception 'active invoice not found'; end if;
  if not (
    public.has_permission('fees.collect')
    or exists (select 1 from public.students s where s.id = v_invoice.student_id and s.profile_id = auth.uid())
    or exists (
      select 1 from public.student_guardians sg join public.parents p on p.id = sg.parent_id
      where sg.student_id = v_invoice.student_id and p.profile_id = auth.uid()
    )
  ) then raise exception 'permission denied'; end if;

  v_balance := v_invoice.total_amount - v_invoice.paid_amount;
  if v_balance <= 0 then raise exception 'invoice has no outstanding balance'; end if;

  update public.payments
  set status = 'expired'
  where invoice_id = p_invoice_id and method = 'online' and status = 'pending'
    and created_at < now() - interval '15 minutes';
  update public.payment_gateway_orders pgo
  set status = 'expired'
  from public.payments p
  where p.id = pgo.payment_id and p.invoice_id = p_invoice_id
    and p.method = 'online' and p.status = 'expired' and pgo.status = 'created';

  select id, amount into v_payment_id, v_amount from public.payments
  where invoice_id = p_invoice_id and method = 'online' and status = 'pending'
    and created_at >= now() - interval '15 minutes'
  order by created_at desc limit 1;
  if v_payment_id is not null and v_amount > v_balance then
    update public.payments set status = 'expired' where id = v_payment_id;
    update public.payment_gateway_orders set status = 'expired'
    where payment_id = v_payment_id and gateway = 'razorpay' and status = 'created';
    v_payment_id := null;
  end if;
  if v_payment_id is null then
    v_amount := v_balance;
    insert into public.payments(receipt_number, invoice_id, amount, method, status)
    values ('RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8)),
      p_invoice_id, v_amount, 'online', 'pending')
    returning id into v_payment_id;
  end if;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'amount', v_amount
  );
end;
$$;

create or replace function public.confirm_online_fee_payment(
  p_gateway_order_id text,
  p_gateway_payment_id text,
  p_amount_paise bigint
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.payment_gateway_orders%rowtype;
  v_payment public.payments%rowtype;
  v_invoice public.fee_invoices%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required'; end if;
  if p_gateway_order_id is null or p_gateway_payment_id is null or p_amount_paise <= 0 then
    raise exception 'invalid gateway confirmation';
  end if;
  select * into v_order from public.payment_gateway_orders
  where gateway_order_id = p_gateway_order_id and gateway = 'razorpay'
  for update;
  if not found or v_order.status not in ('created','paid') then raise exception 'gateway order is not payable'; end if;
  if round(v_order.amount * 100)::bigint <> p_amount_paise then raise exception 'gateway amount mismatch'; end if;
  select * into v_payment from public.payments where id = v_order.payment_id for update;
  if not found then raise exception 'pending fee payment not found'; end if;
  if v_payment.status = 'completed' and v_payment.reference = p_gateway_payment_id and v_order.status = 'paid' then
    return v_payment.id;
  end if;
  if v_payment.status <> 'pending' or v_payment.method <> 'online' then
    raise exception 'fee payment is no longer pending';
  end if;

  select * into v_invoice from public.fee_invoices where id = v_payment.invoice_id for update;
  if v_payment.amount <> v_order.amount or v_invoice.total_amount - v_invoice.paid_amount < v_payment.amount then
    raise exception 'payment no longer matches the invoice balance';
  end if;
  update public.payments
  set status = 'completed', reference = p_gateway_payment_id, paid_at = now()
  where id = v_payment.id;
  update public.fee_invoices
  set paid_amount = paid_amount + v_payment.amount,
      status = case when paid_amount + v_payment.amount >= total_amount then 'paid' else 'part_paid' end,
      updated_at = now()
  where id = v_invoice.id;
  update public.payment_gateway_orders set status = 'paid' where id = v_order.id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (null, 'online_fee_payment_confirmed', 'payments', v_payment.id::text,
    jsonb_build_object('gateway', 'razorpay', 'order_id', p_gateway_order_id, 'payment_id', p_gateway_payment_id, 'amount', v_payment.amount));
  return v_payment.id;
end;
$$;

create or replace function public.publish_school_announcement(
  p_title text,
  p_body text,
  p_target_roles text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_announcement_id uuid;
begin
  if auth.uid() is null or not (public.has_permission('notifications.manage') or public.has_permission('settings.manage')) then
    raise exception 'permission denied';
  end if;
  if p_title is null or length(trim(p_title)) not between 1 and 150
    or p_body is null or length(trim(p_body)) not between 1 and 10000 then
    raise exception 'a title and announcement body are required';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_target_roles, '{}')) as requested_role
    where not exists (select 1 from public.roles r where r.name = requested_role)
  ) then raise exception 'unknown target role'; end if;

  insert into public.announcements(title, body, published, publish_at, created_by, target_roles)
  values (trim(p_title), trim(p_body), true, now(), auth.uid(), coalesce(p_target_roles, '{}'))
  returning id into v_announcement_id;

  insert into public.notifications(user_id, title, body, type)
  select pr.id, trim(p_title), trim(p_body), 'announcement'
  from public.profiles pr
  where pr.active and pr.id <> auth.uid()
    and (
      cardinality(coalesce(p_target_roles, '{}')) = 0
      or exists (
        select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
        where ur.user_id = pr.id and r.name = any (p_target_roles)
      )
    )
    and coalesce((select np.in_app_enabled from public.notification_preferences np
      where np.user_id = pr.id and np.event_type = 'announcement'), true);
  return v_announcement_id;
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id and user_id = auth.uid();
  if not found then raise exception 'notification not found'; end if;
end;
$$;

create or replace function public.get_erp_report(
  p_report text,
  p_start_date date default null,
  p_end_date date default null
) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_data jsonb;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_start_date is not null and p_end_date is not null and p_end_date < p_start_date then
    raise exception 'report date range is invalid';
  end if;

  if p_report = 'class_strength' then
    if not public.has_permission('students.view') then raise exception 'permission denied'; end if;
    select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.class_name), '[]'::jsonb) into v_data
    from (
      select c.name as class_name, count(s.id) filter (where s.status = 'active') as active_students
      from public.classes c left join public.students s on s.class_id = c.id
      group by c.id, c.name, c.level
      order by c.level
    ) report_row;
  elsif p_report = 'attendance_daily' then
    if not (public.has_permission('attendance.view') or public.has_permission('attendance.mark')) then raise exception 'permission denied'; end if;
    select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.attendance_date desc, report_row.class_name), '[]'::jsonb) into v_data
    from (
      select a.attendance_date, c.name as class_name,
        count(*) as marked_count,
        count(*) filter (where a.status = 'present') as present,
        count(*) filter (where a.status = 'absent') as absent,
        count(*) filter (where a.status = 'late') as late,
        count(*) filter (where a.status in ('half_day','excused','leave')) as other_status
      from public.student_attendance a
      left join public.classes c on c.id = a.class_id
      where (p_start_date is null or a.attendance_date >= p_start_date)
        and (p_end_date is null or a.attendance_date <= p_end_date)
      group by a.attendance_date, c.name
      order by a.attendance_date desc, c.name
      limit 1000
    ) report_row;
  elsif p_report = 'fee_collection' then
    if not public.has_permission('fees.collect') then raise exception 'permission denied'; end if;
    select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.payment_date desc), '[]'::jsonb) into v_data
    from (
      select p.paid_at::date as payment_date, p.method,
        count(*) as payment_count,
        sum(p.amount) as gross_collected,
        coalesce((select sum(fr.amount) from public.fee_refunds fr
          where fr.payment_id in (select p2.id from public.payments p2 where p2.paid_at::date = p.paid_at::date and p2.method = p.method)
            and fr.status = 'completed'), 0) as refunded
      from public.payments p
      where p.status = 'completed' and (p_start_date is null or p.paid_at::date >= p_start_date)
        and (p_end_date is null or p.paid_at::date <= p_end_date)
      group by p.paid_at::date, p.method
      order by p.paid_at::date desc, p.method
      limit 1000
    ) report_row;
  elsif p_report = 'library_overdue' then
    if not public.has_permission('library.manage') then raise exception 'permission denied'; end if;
    select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.due_at), '[]'::jsonb) into v_data
    from (
      select b.title as book_title, bc.copy_code, coalesce(pr.full_name, au.email) as borrower,
        bi.issued_at, bi.due_at, greatest(current_date - bi.due_at::date, 0) as days_overdue
      from public.book_issues bi
      join public.book_copies bc on bc.id = bi.copy_id
      join public.books b on b.id = bc.book_id
      join auth.users au on au.id = bi.borrower_id
      left join public.profiles pr on pr.id = bi.borrower_id
      where bi.returned_at is null and bi.due_at < now()
      order by bi.due_at
      limit 1000
    ) report_row;
  elsif p_report = 'operating_finances' then
    if not public.has_permission('accounting.manage') then raise exception 'permission denied'; end if;
    select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.transaction_date desc, report_row.account_name), '[]'::jsonb) into v_data
    from (
      select ft.transaction_date, a.name as account_name, count(*) as transaction_count,
        coalesce(sum(ft.amount) filter (where ft.transaction_type = 'income'), 0) as income,
        coalesce(sum(ft.amount) filter (where ft.transaction_type = 'expense'), 0) as expense,
        coalesce(sum(case when ft.transaction_type = 'income' then ft.amount else -ft.amount end), 0) as net
      from public.financial_transactions ft
      join public.accounts a on a.id = ft.account_id
      where (p_start_date is null or ft.transaction_date >= p_start_date)
        and (p_end_date is null or ft.transaction_date <= p_end_date)
      group by ft.transaction_date, a.name
      order by ft.transaction_date desc, a.name
      limit 1000
    ) report_row;
  else
    raise exception 'unsupported report';
  end if;
  return coalesce(v_data, '[]'::jsonb);
end;
$$;

create or replace function public.notify_parents_of_absence()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_student_name text;
begin
  if new.status not in ('absent','late') then return new; end if;
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then return new; end if;

  select concat_ws(' ', first_name, last_name) into v_student_name
  from public.students where id = new.student_id;
  insert into public.notifications(user_id, title, body, type)
  select p.profile_id,
    case when new.status = 'absent' then 'Student marked absent' else 'Student marked late' end,
    coalesce(v_student_name, 'Your student') || ' was marked ' || new.status || ' on ' || new.attendance_date::text || '.',
    'attendance'
  from public.student_guardians sg
  join public.parents p on p.id = sg.parent_id
  join public.profiles pr on pr.id = p.profile_id and pr.active
  where sg.student_id = new.student_id
    and coalesce((select np.in_app_enabled from public.notification_preferences np
      where np.user_id = p.profile_id and np.event_type = 'attendance'), true);
  return new;
end;
$$;

drop trigger if exists student_absence_notification on public.student_attendance;
create trigger student_absence_notification
  after insert or update of status on public.student_attendance
  for each row execute function public.notify_parents_of_absence();

create or replace function public.log_notification_delivery()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notification_delivery_logs(notification_id, channel, status, delivered_at)
  values (new.id, 'in_app', 'delivered', now())
  on conflict (notification_id, channel) do nothing;
  return new;
end;
$$;

drop trigger if exists notification_in_app_delivery_log on public.notifications;
create trigger notification_in_app_delivery_log
  after insert on public.notifications
  for each row execute function public.log_notification_delivery();

revoke all on function public.calculate_payroll_run(date, date) from public;
revoke all on function public.save_salary_structure(uuid, numeric, numeric, numeric, date) from public;
revoke all on function public.approve_payroll_run(uuid) from public;
revoke all on function public.record_salary_payment(uuid, text, text) from public;
revoke all on function public.review_leave_application(uuid, text, text) from public;
revoke all on function public.process_fee_adjustment(uuid, numeric, text) from public;
revoke all on function public.process_fee_refund(uuid, numeric, text) from public;
revoke all on function public.create_online_fee_payment(uuid) from public;
revoke all on function public.confirm_online_fee_payment(text, text, bigint) from public;
revoke all on function public.publish_school_announcement(text, text, text[]) from public;
revoke all on function public.mark_notification_read(uuid) from public;
revoke all on function public.get_erp_report(text, date, date) from public;
grant execute on function public.calculate_payroll_run(date, date) to authenticated;
grant execute on function public.save_salary_structure(uuid, numeric, numeric, numeric, date) to authenticated;
grant execute on function public.approve_payroll_run(uuid) to authenticated;
grant execute on function public.record_salary_payment(uuid, text, text) to authenticated;
grant execute on function public.review_leave_application(uuid, text, text) to authenticated;
grant execute on function public.process_fee_adjustment(uuid, numeric, text) to authenticated;
grant execute on function public.process_fee_refund(uuid, numeric, text) to authenticated;
grant execute on function public.create_online_fee_payment(uuid) to authenticated;
grant execute on function public.confirm_online_fee_payment(text, text, bigint) to service_role;
grant execute on function public.publish_school_announcement(text, text, text[]) to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.get_erp_report(text, date, date) to authenticated;
grant select, insert, update, delete on public.curriculum_units, public.lesson_plans, public.salary_components,
  public.salary_payments, public.notification_preferences, public.notification_delivery_logs,
  public.fee_adjustments, public.accounts, public.financial_transactions to authenticated;
grant select, insert, update, delete on public.announcements, public.leave_applications, public.leave_types,
  public.salary_structures, public.payroll_runs, public.payslips, public.assignments to authenticated;
