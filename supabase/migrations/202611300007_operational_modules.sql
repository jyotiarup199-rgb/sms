-- Align module RLS with granular permissions rather than unrelated student permissions.
drop policy if exists "manage academic years" on public.academic_years;
drop policy if exists "authorized manage academic years" on public.academic_years;
create policy "manage academic years" on public.academic_years for all
  using (public.has_permission('academics.manage') or public.has_permission('settings.manage'))
  with check (public.has_permission('academics.manage') or public.has_permission('settings.manage'));

drop policy if exists "authorized manage classes" on public.classes;
drop policy if exists "manage classes" on public.classes;
create policy "manage classes" on public.classes for all
  using (public.has_permission('academics.manage')) with check (public.has_permission('academics.manage'));

drop policy if exists "authorized manage sections" on public.sections;
drop policy if exists "manage sections" on public.sections;
create policy "manage sections" on public.sections for all
  using (public.has_permission('academics.manage')) with check (public.has_permission('academics.manage'));

drop policy if exists "authorized manage subjects" on public.subjects;
drop policy if exists "manage subjects" on public.subjects;
create policy "manage subjects" on public.subjects for all
  using (public.has_permission('academics.manage')) with check (public.has_permission('academics.manage'));

drop policy if exists "authorized manage class subjects" on public.class_subjects;
drop policy if exists "manage class subjects" on public.class_subjects;
create policy "manage class subjects" on public.class_subjects for all
  using (public.has_permission('academics.manage')) with check (public.has_permission('academics.manage'));

drop policy if exists "authorized manage timetables" on public.timetables;
drop policy if exists "authorized manage timetable entries" on public.timetable_entries;
drop policy if exists "manage timetables" on public.timetables;
create policy "manage timetables" on public.timetables for all
  using (public.has_permission('timetable.manage')) with check (public.has_permission('timetable.manage'));
drop policy if exists "manage timetable entries" on public.timetable_entries;
create policy "manage timetable entries" on public.timetable_entries for all
  using (public.has_permission('timetable.manage')) with check (public.has_permission('timetable.manage'));
drop policy if exists "manage periods" on public.periods;
create policy "manage periods" on public.periods for all
  using (public.has_permission('timetable.manage')) with check (public.has_permission('timetable.manage'));
drop policy if exists "manage classrooms" on public.classrooms;
create policy "manage classrooms" on public.classrooms for all
  using (public.has_permission('timetable.manage')) with check (public.has_permission('timetable.manage'));
drop policy if exists "manage teacher assignments" on public.teacher_assignments;
create policy "manage teacher assignments" on public.teacher_assignments for all
  using (public.has_permission('academics.manage')) with check (public.has_permission('academics.manage'));

create or replace function public.prevent_timetable_entry_conflicts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_timetable public.timetables%rowtype;
begin
  select * into v_timetable from public.timetables where id = new.timetable_id;
  if not found then raise exception 'timetable not found'; end if;
  perform pg_advisory_xact_lock(hashtext(v_timetable.academic_year_id::text || new.weekday::text || new.period_id::text));

  if exists (
    select 1
    from public.timetable_entries other_entry
    join public.timetables other_timetable on other_timetable.id::text = other_entry.timetable_id::text
    where other_entry.id::text <> coalesce(new.id::text, '')
      and other_entry.weekday = new.weekday
      and other_entry.period_id::text = new.period_id::text
      and other_timetable.academic_year_id::text = v_timetable.academic_year_id::text
      and other_timetable.class_id::text = v_timetable.class_id::text
      and (other_timetable.section_id is null or v_timetable.section_id is null
        or other_timetable.section_id::text = v_timetable.section_id::text)
  ) then raise exception 'class already has an entry in this period'; end if;

  if new.employee_id is not null and exists (
    select 1
    from public.timetable_entries other_entry
    join public.timetables other_timetable on other_timetable.id::text = other_entry.timetable_id::text
    where other_entry.id::text <> coalesce(new.id::text, '')
      and other_entry.weekday = new.weekday
      and other_entry.period_id::text = new.period_id::text
      and other_entry.employee_id::text = new.employee_id::text
      and other_timetable.academic_year_id::text = v_timetable.academic_year_id::text
  ) then raise exception 'teacher already has an entry in this period'; end if;

  if new.classroom_id is not null and exists (
    select 1
    from public.timetable_entries other_entry
    join public.timetables other_timetable on other_timetable.id::text = other_entry.timetable_id::text
    where other_entry.id::text <> coalesce(new.id::text, '')
      and other_entry.weekday = new.weekday
      and other_entry.period_id::text = new.period_id::text
      and other_entry.classroom_id::text = new.classroom_id::text
      and other_timetable.academic_year_id::text = v_timetable.academic_year_id::text
  ) then raise exception 'classroom already has an entry in this period'; end if;
  return new;
end;
$$;
drop trigger if exists timetable_entry_conflict_check on public.timetable_entries;
create trigger timetable_entry_conflict_check
  before insert or update on public.timetable_entries
  for each row execute function public.prevent_timetable_entry_conflicts();

drop policy if exists "manage examinations" on public.examinations;
drop policy if exists "authorized manage examinations" on public.examinations;
create policy "manage examinations" on public.examinations for all
  using (public.has_permission('examinations.manage')) with check (public.has_permission('examinations.manage'));
drop policy if exists "manage exam schedules" on public.exam_schedules;
drop policy if exists "authorized manage exam schedules" on public.exam_schedules;
create policy "manage exam schedules" on public.exam_schedules for all
  using (public.has_permission('examinations.manage')) with check (public.has_permission('examinations.manage'));
drop policy if exists "manage student marks" on public.student_marks;
drop policy if exists "manage authorized marks" on public.student_marks;
create policy "manage student marks" on public.student_marks for all
  using (public.has_permission('examinations.manage')) with check (public.has_permission('examinations.manage'));
drop policy if exists "read published results" on public.published_results;
create policy "read published results" on public.published_results for select using (
  public.has_permission('results.publish')
  or public.has_permission('examinations.manage')
  or exists (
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
);
create table if not exists public.student_mark_history (
  id uuid primary key default gen_random_uuid(),
  mark_id uuid not null references public.student_marks(id) on delete cascade,
  action text not null check (action in ('insert','update')),
  previous_data jsonb,
  new_data jsonb not null,
  changed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.student_mark_history enable row level security;
drop policy if exists "read student mark history" on public.student_mark_history;
create policy "read student mark history" on public.student_mark_history for select
  using (public.has_permission('examinations.manage') or public.has_permission('results.publish'));
create or replace function public.log_student_mark_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.student_mark_history(mark_id, action, previous_data, new_data, changed_by)
  values (
    new.id,
    case when tg_op = 'INSERT' then 'insert' else 'update' end,
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new),
    auth.uid()
  );
  return new;
end;
$$;
drop trigger if exists student_mark_change_history on public.student_marks;
create trigger student_mark_change_history
  after insert or update on public.student_marks
  for each row execute function public.log_student_mark_change();
drop policy if exists "manage grading schemes" on public.grading_schemes;
create policy "manage grading schemes" on public.grading_schemes for all
  using (public.has_permission('examinations.manage')) with check (public.has_permission('examinations.manage'));
drop policy if exists "manage grade scales" on public.grade_scales;
create policy "manage grade scales" on public.grade_scales for all
  using (public.has_permission('examinations.manage')) with check (public.has_permission('examinations.manage'));
create unique index if not exists one_active_grading_scheme
  on public.grading_schemes(active) where active;
create or replace function public.prevent_overlapping_grade_scales()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.minimum_percentage < 0 or new.maximum_percentage > 100 then
    raise exception 'grade ranges must be between 0 and 100';
  end if;
  perform pg_advisory_xact_lock(hashtext(new.scheme_id::text));
  if exists (
    select 1 from public.grade_scales existing
    where existing.scheme_id::text = new.scheme_id::text
      and existing.id::text <> coalesce(new.id::text, '')
      and existing.minimum_percentage <= new.maximum_percentage
      and existing.maximum_percentage >= new.minimum_percentage
  ) then raise exception 'grade percentage ranges cannot overlap'; end if;
  return new;
end;
$$;
drop trigger if exists grade_scale_range_check on public.grade_scales;
create trigger grade_scale_range_check
  before insert or update on public.grade_scales
  for each row execute function public.prevent_overlapping_grade_scales();

create table if not exists public.published_result_history (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.published_results(id) on delete cascade,
  action text not null check (action in ('insert','update')),
  previous_data jsonb,
  new_data jsonb not null,
  changed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.published_result_history enable row level security;
drop policy if exists "read published result history" on public.published_result_history;
create policy "read published result history" on public.published_result_history for select
  using (public.has_permission('results.publish') or public.has_permission('examinations.manage'));
create or replace function public.log_published_result_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.published_result_history(result_id, action, previous_data, new_data, changed_by)
  values (
    new.id,
    case when tg_op = 'INSERT' then 'insert' else 'update' end,
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new),
    auth.uid()
  );
  return new;
end;
$$;
drop trigger if exists published_result_change_history on public.published_results;
create trigger published_result_change_history
  after insert or update on public.published_results
  for each row execute function public.log_published_result_change();

drop policy if exists "manage fee categories" on public.fee_categories;
create policy "manage fee categories" on public.fee_categories for all
  using (public.has_permission('fees.collect')) with check (public.has_permission('fees.collect'));
drop policy if exists "manage fee structures" on public.fee_structures;
create policy "manage fee structures" on public.fee_structures for all
  using (public.has_permission('fees.collect')) with check (public.has_permission('fees.collect'));
drop policy if exists "read fee structures" on public.fee_structures;
create policy "read fee structures" on public.fee_structures for select using (auth.uid() is not null);
drop policy if exists "manage fee structure items" on public.fee_structure_items;
create policy "manage fee structure items" on public.fee_structure_items for all
  using (public.has_permission('fees.collect')) with check (public.has_permission('fees.collect'));

create table if not exists public.fee_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices(id) on delete restrict,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);
alter table public.fee_invoice_items enable row level security;
drop policy if exists "read invoice items" on public.fee_invoice_items;
create policy "read invoice items" on public.fee_invoice_items for select
  using (public.has_permission('fees.collect') or exists (
    select 1 from public.fee_invoices fi
    join public.students st on st.id::text = fi.student_id::text
    where fi.id::text = fee_invoice_items.invoice_id::text and st.profile_id::text = auth.uid()::text
  ));
drop policy if exists "manage invoice items" on public.fee_invoice_items;
create policy "manage invoice items" on public.fee_invoice_items for all
  using (public.has_permission('fees.collect')) with check (public.has_permission('fees.collect'));
alter table public.fee_invoices add column if not exists fee_structure_id uuid references public.fee_structures(id);
create unique index if not exists one_invoice_per_student_fee_structure
  on public.fee_invoices(student_id, fee_structure_id) where fee_structure_id is not null;

drop policy if exists "authorized manage employees" on public.employees;
drop policy if exists "manage employees" on public.employees;
create policy "manage employees" on public.employees for all
  using (public.has_permission('staff.manage')) with check (public.has_permission('staff.manage'));

drop policy if exists "read book categories" on public.book_categories;
create policy "read book categories" on public.book_categories for select using (auth.uid() is not null);
drop policy if exists "manage book categories" on public.book_categories;
create policy "manage book categories" on public.book_categories for all
  using (public.has_permission('library.manage')) with check (public.has_permission('library.manage'));
drop policy if exists "read books" on public.books;
create policy "read books" on public.books for select using (auth.uid() is not null);
drop policy if exists "manage books" on public.books;
create policy "manage books" on public.books for all
  using (public.has_permission('library.manage')) with check (public.has_permission('library.manage'));
drop policy if exists "read book copies" on public.book_copies;
create policy "read book copies" on public.book_copies for select using (auth.uid() is not null);
drop policy if exists "create book copies" on public.book_copies;
create policy "create book copies" on public.book_copies for insert with check (public.has_permission('library.manage'));
drop policy if exists "read own or managed book issues" on public.book_issues;
create policy "read own or managed book issues" on public.book_issues for select
  using (borrower_id::text = auth.uid()::text or public.has_permission('library.manage'));

drop policy if exists "read vehicles" on public.vehicles;
create policy "read vehicles" on public.vehicles for select using (auth.uid() is not null);
drop policy if exists "manage vehicles" on public.vehicles;
create policy "manage vehicles" on public.vehicles for all
  using (public.has_permission('transport.manage')) with check (public.has_permission('transport.manage'));
drop policy if exists "read transport routes" on public.transport_routes;
create policy "read transport routes" on public.transport_routes for select using (auth.uid() is not null);
drop policy if exists "manage transport routes" on public.transport_routes;
create policy "manage transport routes" on public.transport_routes for all
  using (public.has_permission('transport.manage')) with check (public.has_permission('transport.manage'));
drop policy if exists "manage student transport assignments" on public.student_transport_assignments;
create policy "manage student transport assignments" on public.student_transport_assignments for all
  using (public.has_permission('transport.manage')) with check (public.has_permission('transport.manage'));
drop policy if exists "read own transport assignment" on public.student_transport_assignments;
create policy "read own transport assignment" on public.student_transport_assignments for select
  using (exists (
    select 1 from public.students s
    where s.id::text = student_transport_assignments.student_id::text
      and s.profile_id::text = auth.uid()::text
  ));

create table if not exists public.transport_drivers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  licence_number text not null unique,
  licence_expiry date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.vehicles add column if not exists driver_id uuid references public.transport_drivers(id) on delete set null;
alter table public.vehicles add column if not exists insurance_expiry date;
alter table public.vehicles add column if not exists fitness_expiry date;
alter table public.vehicles add column if not exists permit_expiry date;
alter table public.transport_routes add column if not exists pickup_time time;
alter table public.transport_routes add column if not exists drop_time time;
create table if not exists public.transport_route_stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.transport_routes(id) on delete cascade,
  stop_name text not null,
  stop_order integer not null check (stop_order > 0),
  pickup_time time,
  drop_time time,
  unique (route_id, stop_order)
);
alter table public.transport_drivers enable row level security;
alter table public.transport_route_stops enable row level security;
drop policy if exists "read transport drivers" on public.transport_drivers;
create policy "read transport drivers" on public.transport_drivers for select using (auth.uid() is not null);
drop policy if exists "manage transport drivers" on public.transport_drivers;
create policy "manage transport drivers" on public.transport_drivers for all
  using (public.has_permission('transport.manage')) with check (public.has_permission('transport.manage'));
drop policy if exists "read transport route stops" on public.transport_route_stops;
create policy "read transport route stops" on public.transport_route_stops for select using (auth.uid() is not null);
drop policy if exists "manage transport route stops" on public.transport_route_stops;
create policy "manage transport route stops" on public.transport_route_stops for all
  using (public.has_permission('transport.manage')) with check (public.has_permission('transport.manage'));

create table if not exists public.employee_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late','half_day','leave')),
  check_in time,
  check_out time,
  remarks text,
  marked_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (employee_id, attendance_date)
);
alter table public.employees add column if not exists qualification text;
alter table public.employees add column if not exists experience_years integer check (experience_years is null or experience_years >= 0);
alter table public.employees add column if not exists documents_path text;
alter table public.employee_attendance enable row level security;
drop policy if exists "read employee attendance" on public.employee_attendance;
create policy "read employee attendance" on public.employee_attendance for select
  using (public.has_permission('staff.manage'));
drop policy if exists "manage employee attendance" on public.employee_attendance;
create policy "manage employee attendance" on public.employee_attendance for all
  using (public.has_permission('staff.manage')) with check (public.has_permission('staff.manage'));
create table if not exists public.employee_attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.employee_attendance(id) on delete cascade,
  previous_status text not null,
  new_status text not null,
  corrected_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.employee_attendance_corrections enable row level security;
drop policy if exists "read employee attendance corrections" on public.employee_attendance_corrections;
create policy "read employee attendance corrections" on public.employee_attendance_corrections for select
  using (public.has_permission('staff.manage'));
create or replace function public.log_employee_attendance_correction()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.employee_attendance_corrections(attendance_id, previous_status, new_status, corrected_by)
    values (old.id, old.status, new.status, auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists employee_attendance_correction_history on public.employee_attendance;
create trigger employee_attendance_correction_history
  after update on public.employee_attendance
  for each row execute function public.log_employee_attendance_correction();

drop policy if exists "module attendance readers" on public.student_attendance;
create policy "module attendance readers" on public.student_attendance for select
  using (public.has_permission('attendance.mark'));
drop policy if exists "read attendance correction history" on public.attendance_corrections;
create policy "read attendance correction history" on public.attendance_corrections for select
  using (public.has_permission('attendance.view') or public.has_permission('attendance.mark'));

create or replace function public.log_attendance_correction()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.attendance_corrections(attendance_id, previous_status, new_status, reason, corrected_by)
    values (old.id, old.status, new.status, new.remarks, auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists attendance_correction_history on public.student_attendance;
create trigger attendance_correction_history
  after update on public.student_attendance
  for each row execute function public.log_attendance_correction();

create or replace function public.is_assigned_teacher_for_student(
  p_class_id uuid,
  p_section_id uuid
) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.employees e
    join public.teacher_assignments ta on ta.employee_id::text = e.id::text
    where e.profile_id::text = auth.uid()::text
      and ta.class_id::text = p_class_id::text
      and (ta.section_id is null or ta.section_id::text = p_section_id::text)
  );
$$;

drop policy if exists "assigned teachers read class students" on public.students;
create policy "assigned teachers read class students" on public.students for select
  using (public.is_assigned_teacher_for_student(class_id, section_id));

create or replace function public.list_module_students(p_module text)
returns table (
  id uuid,
  student_code text,
  display_name text,
  class_id uuid,
  class_name text,
  section_id uuid,
  section_name text
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or (
    (p_module = 'fees' and not public.has_permission('fees.collect'))
    or     (p_module = 'transport' and not public.has_permission('transport.manage'))
    or (p_module = 'exams' and not public.has_permission('examinations.manage'))
    or p_module is null
    or p_module not in ('fees','transport','exams')
  ) then raise exception 'permission denied'; end if;

  return query
  select s.id, s.student_id, concat_ws(' ', s.first_name, s.last_name),
         s.class_id, c.name, s.section_id, sec.name
  from public.students s
  left join public.classes c on c.id::text = s.class_id::text
  left join public.sections sec on sec.id::text = s.section_id::text
  where s.status = 'active'
  order by s.first_name, s.last_name
  limit 1000;
end;
$$;

create or replace function public.create_fee_invoice(
  p_student_id uuid,
  p_description text,
  p_amount numeric,
  p_due_date date default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_invoice_number text;
begin
  if auth.uid() is null or not public.has_permission('fees.collect') then
    raise exception 'permission denied';
  end if;
  if p_amount is null or p_amount <= 0 or p_description is null or length(trim(p_description)) = 0 then
    raise exception 'invoice description and positive amount are required';
  end if;
  if not exists (select 1 from public.students where id::text = p_student_id::text and status = 'active') then
    raise exception 'active student not found';
  end if;

  v_invoice_number := 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  insert into public.fee_invoices(invoice_number, student_id, due_date, status, total_amount, paid_amount)
  values (v_invoice_number, p_student_id, p_due_date, 'unpaid', p_amount, 0)
  returning id into v_invoice_id;
  insert into public.fee_invoice_items(invoice_id, description, amount)
  values (v_invoice_id, trim(p_description), p_amount);
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'fee_invoice_created', 'fee_invoices', v_invoice_id::text,
    jsonb_build_object('student_id', p_student_id, 'amount', p_amount, 'due_date', p_due_date));
  return v_invoice_id;
end;
$$;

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
  if auth.uid() is null or not public.has_permission('fees.collect') then
    raise exception 'permission denied';
  end if;
  if p_amount is null or p_amount <= 0
    or p_method is null or p_method not in ('cash','bank_transfer','upi','cheque','other')
    or length(coalesce(p_reference, '')) > 100 then
    raise exception 'invalid offline payment details';
  end if;
  select * into v_invoice from public.fee_invoices where id = p_invoice_id for update;
  if not found then raise exception 'invoice not found'; end if;
  if p_amount > (v_invoice.total_amount - v_invoice.paid_amount) then
    raise exception 'payment exceeds the outstanding balance';
  end if;

  v_receipt := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  insert into public.payments (receipt_number, invoice_id, amount, method, reference, status, collected_by, paid_at)
  values (v_receipt, p_invoice_id, p_amount, p_method, nullif(trim(p_reference), ''), 'completed', auth.uid(), now())
  returning id into v_payment_id;
  update public.fee_invoices
  set paid_amount = paid_amount + p_amount,
      status = case when paid_amount + p_amount >= total_amount then 'paid' else 'part_paid' end,
      updated_at = now()
  where id = p_invoice_id;
  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'offline_fee_collected', 'payments', v_payment_id::text,
    jsonb_build_object('amount', p_amount, 'method', p_method, 'reference', p_reference));
  return v_payment_id;
end;
$$;

create or replace function public.create_invoice_from_fee_structure(
  p_student_id uuid,
  p_fee_structure_id uuid
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_structure public.fee_structures%rowtype;
  v_invoice_id uuid;
  v_total numeric(12,2);
  v_invoice_number text;
  v_item_count integer;
begin
  if auth.uid() is null or not public.has_permission('fees.collect') then
    raise exception 'permission denied';
  end if;
  select * into v_structure from public.fee_structures
  where id = p_fee_structure_id and active for update;
  if not found then raise exception 'active fee structure not found'; end if;
  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.status = 'active'
      and (v_structure.class_id is null or s.class_id::text = v_structure.class_id::text)
  ) then raise exception 'active student does not match the fee structure'; end if;

  select coalesce(sum(amount), 0), count(*) into v_total, v_item_count
  from public.fee_structure_items where fee_structure_id = p_fee_structure_id;
  if v_item_count = 0 or v_total <= 0 then raise exception 'fee structure must contain positive fee items'; end if;
  v_invoice_number := 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  insert into public.fee_invoices(invoice_number, student_id, academic_year_id, fee_structure_id, due_date, status, total_amount, paid_amount)
  values (
    v_invoice_number, p_student_id, v_structure.academic_year_id,
    p_fee_structure_id,
    (select min(due_date) from public.fee_structure_items where fee_structure_id = p_fee_structure_id),
    'unpaid', v_total, 0
  )
  returning id into v_invoice_id;
  insert into public.fee_invoice_items(invoice_id, description, amount)
  select v_invoice_id, fc.name, fsi.amount
  from public.fee_structure_items fsi
  join public.fee_categories fc on fc.id::text = fsi.category_id::text
  where fsi.fee_structure_id = p_fee_structure_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'fee_structure_invoice_created', 'fee_invoices', v_invoice_id::text,
    jsonb_build_object('student_id', p_student_id, 'fee_structure_id', p_fee_structure_id, 'amount', v_total));
  return v_invoice_id;
end;
$$;

drop function if exists public.create_library_book(text, text, text, text, integer);
create or replace function public.create_library_book(
  p_title text,
  p_author text,
  p_publisher text,
  p_isbn text,
  p_total_copies integer,
  p_category_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_book_id uuid;
  v_copy_number integer;
begin
  if auth.uid() is null or not public.has_permission('library.manage') then
    raise exception 'permission denied';
  end if;
  if p_title is null or length(trim(p_title)) = 0 or p_total_copies is null or p_total_copies < 1 or p_total_copies > 500 then
    raise exception 'title and a valid copy count are required';
  end if;
  if p_category_id is not null and not exists (select 1 from public.book_categories where id = p_category_id) then
    raise exception 'book category not found';
  end if;
  insert into public.books(title, author, publisher, isbn, total_copies, category_id)
  values (trim(p_title), nullif(trim(p_author), ''), nullif(trim(p_publisher), ''), nullif(trim(p_isbn), ''), p_total_copies, p_category_id)
  returning id into v_book_id;
  for v_copy_number in 1..p_total_copies loop
    insert into public.book_copies(book_id, copy_code, available)
    values (v_book_id, 'BK-' || upper(substr(gen_random_uuid()::text, 1, 12)), true);
  end loop;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'library_book_created', 'books', v_book_id::text,
    jsonb_build_object('title', p_title, 'copies', p_total_copies));
  return v_book_id;
end;
$$;

create or replace function public.list_library_borrowers(p_search text default '')
returns table (id uuid, full_name text)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('library.manage') then
    raise exception 'permission denied';
  end if;
  return query
  select pr.id, coalesce(pr.full_name, au.email)
  from public.profiles pr
  join auth.users au on au.id::text = pr.id::text
  where pr.active and coalesce(pr.full_name, au.email) ilike '%' || coalesce(p_search, '') || '%'
  order by coalesce(pr.full_name, au.email)
  limit 100;
end;
$$;

create or replace function public.set_active_academic_year(p_academic_year_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('academics.manage') then
    raise exception 'permission denied';
  end if;
  perform 1 from public.academic_years where id = p_academic_year_id for update;
  if not found then raise exception 'academic year not found'; end if;
  update public.academic_years set is_active = false where is_active;
  update public.academic_years set is_active = true where id = p_academic_year_id;
end;
$$;

create or replace function public.set_active_grading_scheme(p_scheme_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('examinations.manage') then
    raise exception 'permission denied';
  end if;
  perform 1 from public.grading_schemes where id = p_scheme_id for update;
  if not found then raise exception 'grading scheme not found'; end if;
  update public.grading_schemes set active = false where active;
  update public.grading_schemes set active = true where id = p_scheme_id;
end;
$$;

create or replace function public.issue_book_copy(
  p_copy_id uuid,
  p_borrower_id uuid,
  p_due_at timestamptz
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_issue_id uuid;
begin
  if auth.uid() is null or not (
    public.has_permission('library.manage')
    or (p_borrower_id::text = auth.uid()::text and exists (
      select 1 from public.profiles where id::text = auth.uid()::text and active
    ))
  ) then raise exception 'permission denied'; end if;
  if p_due_at <= now() then raise exception 'due date must be in the future'; end if;
  if not exists (select 1 from public.profiles where id::text = p_borrower_id::text and active) then
    raise exception 'active borrower profile not found';
  end if;

  perform 1 from public.book_copies where id = p_copy_id and available for update;
  if not found then raise exception 'book copy is unavailable'; end if;

  update public.book_copies set available = false where id = p_copy_id;
  insert into public.book_issues(copy_id, borrower_id, due_at)
  values (p_copy_id, p_borrower_id, p_due_at)
  returning id into v_issue_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'library_book_issued', 'book_issues', v_issue_id::text,
    jsonb_build_object('copy_id', p_copy_id, 'borrower_id', p_borrower_id, 'due_at', p_due_at));
  return v_issue_id;
end;
$$;

create or replace function public.return_book_issue(p_issue_id uuid, p_fine numeric default 0)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_copy_id uuid;
  v_borrower_id uuid;
begin
  if auth.uid() is null or p_fine is null or p_fine < 0 then raise exception 'invalid return request'; end if;
  select copy_id, borrower_id into v_copy_id, v_borrower_id
  from public.book_issues where id = p_issue_id and returned_at is null for update;
  if not found then raise exception 'active book issue not found'; end if;
  if v_borrower_id::text <> auth.uid()::text and not public.has_permission('library.manage') then
    raise exception 'permission denied';
  end if;

  update public.book_issues set returned_at = now(), fine_amount = p_fine where id = p_issue_id;
  update public.book_copies set available = true where id = v_copy_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'library_book_returned', 'book_issues', p_issue_id::text, jsonb_build_object('fine_amount', p_fine));
end;
$$;

create or replace function public.renew_book_issue(p_issue_id uuid, p_due_at timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_borrower_id uuid;
  v_old_due_at timestamptz;
begin
  if auth.uid() is null or p_due_at is null then raise exception 'invalid renewal request'; end if;
  select borrower_id, due_at into v_borrower_id, v_old_due_at
  from public.book_issues where id = p_issue_id and returned_at is null for update;
  if not found then raise exception 'active book issue not found'; end if;
  if v_borrower_id::text <> auth.uid()::text and not public.has_permission('library.manage') then
    raise exception 'permission denied';
  end if;
  if p_due_at <= v_old_due_at then raise exception 'new due date must be later than current due date'; end if;
  update public.book_issues set due_at = p_due_at where id = p_issue_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'library_book_renewed', 'book_issues', p_issue_id::text, jsonb_build_object('due_at', p_due_at));
end;
$$;

create or replace function public.list_library_issue_history()
returns table (
  id uuid,
  copy_id uuid,
  copy_code text,
  book_title text,
  borrower_id uuid,
  borrower_name text,
  issued_at timestamptz,
  due_at timestamptz,
  returned_at timestamptz,
  fine_amount numeric
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('library.manage') then
    raise exception 'permission denied';
  end if;
  return query
  select bi.id, bc.id, bc.copy_code, b.title, bi.borrower_id,
         coalesce(pr.full_name, au.email), bi.issued_at, bi.due_at, bi.returned_at, bi.fine_amount
  from public.book_issues bi
  join public.book_copies bc on bc.id::text = bi.copy_id::text
  join public.books b on b.id::text = bc.book_id::text
  join auth.users au on au.id::text = bi.borrower_id::text
  left join public.profiles pr on pr.id::text = bi.borrower_id::text
  order by bi.issued_at desc
  limit 1000;
end;
$$;

create or replace function public.enter_exam_marks(p_schedule_id uuid, p_marks jsonb)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_schedule public.exam_schedules%rowtype;
  v_mark jsonb;
  v_student_id uuid;
  v_status text;
  v_value numeric;
  v_count integer := 0;
begin
  if auth.uid() is null or not public.has_permission('examinations.manage') then
    raise exception 'permission denied';
  end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' then raise exception 'marks must be an array'; end if;
  select * into v_schedule from public.exam_schedules where id = p_schedule_id for update;
  if not found then raise exception 'exam schedule not found'; end if;

  for v_mark in select value from jsonb_array_elements(p_marks)
  loop
    v_student_id := (v_mark->>'student_id')::uuid;
    v_status := coalesce(v_mark->>'status', 'present');
    v_value := nullif(v_mark->>'obtained_marks', '')::numeric;
    if v_status not in ('present','absent','exempt') then raise exception 'invalid marks status'; end if;
    if v_status = 'present' and (v_value is null or v_value < 0 or v_value > v_schedule.maximum_marks) then
      raise exception 'marks outside valid range';
    end if;
    if not exists (
      select 1 from public.students s where s.id::text = v_student_id::text
        and s.class_id::text = v_schedule.class_id::text
    ) then raise exception 'student does not belong to this exam class'; end if;

    insert into public.student_marks(schedule_id, student_id, obtained_marks, status, entered_by, updated_at)
    values (p_schedule_id, v_student_id, case when v_status = 'present' then v_value else null end, v_status, auth.uid(), now())
    on conflict (schedule_id, student_id) do update
      set obtained_marks = excluded.obtained_marks,
          status = excluded.status,
          entered_by = excluded.entered_by,
          updated_at = excluded.updated_at;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.publish_exam_results(p_examination_id uuid)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null or not public.has_permission('results.publish') then
    raise exception 'permission denied';
  end if;
  if not exists (select 1 from public.examinations where id = p_examination_id) then
    raise exception 'examination not found';
  end if;
  if not exists (select 1 from public.exam_schedules where examination_id = p_examination_id) then
    raise exception 'at least one exam schedule is required before publishing';
  end if;
  if exists (
    select 1 from public.exam_schedules es
    join public.students s on s.class_id::text = es.class_id::text and s.status = 'active'
    left join public.student_marks sm on sm.schedule_id = es.id and sm.student_id::text = s.id::text
    where es.examination_id::text = p_examination_id::text and sm.id is null
  ) then raise exception 'marks must be entered for every active student before publishing'; end if;

  insert into public.published_results(examination_id, student_id, total_marks, percentage, grade, pass_status, published_by, published_at)
  select p_examination_id,
         totals.student_id,
         totals.obtained,
         case when totals.maximum > 0 then round(totals.obtained * 100 / totals.maximum, 2) else 0 end,
         grade.grade,
         totals.passed,
         auth.uid(),
         now()
  from (
    select sm.student_id,
           sum(coalesce(sm.obtained_marks, 0)) as obtained,
           sum(es.maximum_marks) as maximum,
           bool_and(sm.status <> 'absent' and (sm.status = 'exempt' or coalesce(sm.obtained_marks, 0) >= es.passing_marks)) as passed
    from public.student_marks sm
    join public.exam_schedules es on es.id::text = sm.schedule_id::text
    where es.examination_id::text = p_examination_id::text
    group by sm.student_id
  ) totals
  left join lateral (
    select gs.grade
    from public.grade_scales gs
    join public.grading_schemes scheme on scheme.id::text = gs.scheme_id::text and scheme.active
    where (case when totals.maximum > 0 then totals.obtained * 100 / totals.maximum else 0 end)
      between gs.minimum_percentage and gs.maximum_percentage
    order by gs.minimum_percentage desc
    limit 1
  ) grade on true
  on conflict (examination_id, student_id) do update
    set total_marks = excluded.total_marks,
        percentage = excluded.percentage,
        grade = excluded.grade,
        pass_status = excluded.pass_status,
        published_by = excluded.published_by,
        published_at = excluded.published_at;

  get diagnostics v_count = row_count;
  update public.examinations set status = 'published' where id = p_examination_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'exam_results_published', 'examinations', p_examination_id::text, jsonb_build_object('result_count', v_count));
  return v_count;
end;
$$;

create unique index if not exists one_active_transport_assignment_per_student
  on public.student_transport_assignments(student_id) where active;

create or replace function public.assign_student_transport_route(
  p_student_id uuid,
  p_route_id uuid,
  p_pickup_stop text default null,
  p_drop_stop text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_assignment_id uuid;
begin
  if auth.uid() is null or not public.has_permission('transport.manage') then
    raise exception 'permission denied';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and status = 'active') then
    raise exception 'active student not found';
  end if;
  if not exists (select 1 from public.transport_routes where id = p_route_id) then
    raise exception 'transport route not found';
  end if;

  update public.student_transport_assignments
  set active = false
  where student_id = p_student_id and active and route_id <> p_route_id;

  insert into public.student_transport_assignments(student_id, route_id, pickup_stop, drop_stop, active)
  values (p_student_id, p_route_id, nullif(trim(p_pickup_stop), ''), nullif(trim(p_drop_stop), ''), true)
  on conflict (student_id, route_id) do update
    set pickup_stop = excluded.pickup_stop,
        drop_stop = excluded.drop_stop,
        active = true
  returning id into v_assignment_id;

  insert into public.audit_logs(actor_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'transport_route_assigned', 'student_transport_assignments', v_assignment_id::text,
    jsonb_build_object('student_id', p_student_id, 'route_id', p_route_id));
  return v_assignment_id;
end;
$$;

revoke all on function public.set_active_academic_year(uuid) from public;
revoke all on function public.set_active_grading_scheme(uuid) from public;
revoke all on function public.issue_book_copy(uuid, uuid, timestamptz) from public;
revoke all on function public.return_book_issue(uuid, numeric) from public;
revoke all on function public.renew_book_issue(uuid, timestamptz) from public;
revoke all on function public.enter_exam_marks(uuid, jsonb) from public;
revoke all on function public.publish_exam_results(uuid) from public;
revoke all on function public.create_fee_invoice(uuid, text, numeric, date) from public;
revoke all on function public.create_invoice_from_fee_structure(uuid, uuid) from public;
revoke all on function public.process_offline_fee_payment(uuid, numeric, text, text) from public;
revoke all on function public.create_library_book(text, text, text, text, integer, uuid) from public;
revoke all on function public.assign_student_transport_route(uuid, uuid, text, text) from public;
revoke all on function public.list_library_issue_history() from public;
grant execute on function public.set_active_academic_year(uuid) to authenticated;
grant execute on function public.set_active_grading_scheme(uuid) to authenticated;
grant execute on function public.issue_book_copy(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.return_book_issue(uuid, numeric) to authenticated;
grant execute on function public.renew_book_issue(uuid, timestamptz) to authenticated;
grant execute on function public.enter_exam_marks(uuid, jsonb) to authenticated;
grant execute on function public.publish_exam_results(uuid) to authenticated;
grant execute on function public.create_fee_invoice(uuid, text, numeric, date) to authenticated;
grant execute on function public.create_invoice_from_fee_structure(uuid, uuid) to authenticated;
grant execute on function public.process_offline_fee_payment(uuid, numeric, text, text) to authenticated;
grant execute on function public.create_library_book(text, text, text, text, integer, uuid) to authenticated;
grant execute on function public.assign_student_transport_route(uuid, uuid, text, text) to authenticated;
grant execute on function public.list_library_issue_history() to authenticated;
revoke all on function public.list_module_students(text) from public;
revoke all on function public.list_library_borrowers(text) from public;
grant execute on function public.list_module_students(text) to authenticated;
grant execute on function public.list_library_borrowers(text) to authenticated;
