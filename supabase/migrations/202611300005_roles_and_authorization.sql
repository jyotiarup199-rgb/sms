insert into public.roles (name, description) values
  ('Vice Principal', 'Assigned school administrative permissions'),
  ('Academic Admin', 'Academic operations and results'),
  ('Admission Officer', 'Admissions and student registration'),
  ('Class Teacher', 'Assigned class operations'),
  ('HR Manager', 'Employee and payroll operations'),
  ('Transport Manager', 'Transport operations'),
  ('Receptionist', 'Enquiries and front-office operations'),
  ('Staff', 'Assigned staff functions')
on conflict (name) do nothing;

insert into public.permissions (key, description) values
  ('admissions.manage', 'Manage admission enquiries and applications'),
  ('academics.manage', 'Manage academic configuration'),
  ('timetable.manage', 'Manage timetables'),
  ('assignments.manage', 'Manage assignments'),
  ('examinations.manage', 'Manage examinations and marks'),
  ('staff.manage', 'Manage staff records'),
  ('payroll.manage', 'Manage payroll'),
  ('library.manage', 'Manage library catalogue and circulation'),
  ('transport.manage', 'Manage transport'),
  ('frontoffice.manage', 'Manage front-office records'),
  ('cms.manage', 'Manage public website content'),
  ('reports.view', 'View administrative reports')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.name = 'Super Admin'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on
  (r.name = 'Principal' and p.key in (
    'students.view','attendance.view','results.publish','reports.view','reports.export',
    'admissions.manage','academics.manage','timetable.manage','examinations.manage',
    'staff.manage','library.manage','transport.manage','frontoffice.manage','cms.manage'
  ))
  or (r.name = 'Vice Principal' and p.key in (
    'students.view','students.update','attendance.view','attendance.mark','results.publish',
    'reports.view','admissions.manage','academics.manage','timetable.manage',
    'assignments.manage','examinations.manage'
  ))
  or (r.name = 'Academic Admin' and p.key in (
    'students.view','students.create','students.update','attendance.view','attendance.mark',
    'results.publish','reports.view','admissions.manage','academics.manage',
    'timetable.manage','assignments.manage','examinations.manage'
  ))
  or (r.name = 'Admission Officer' and p.key in (
    'students.view','students.create','students.update','admissions.manage','reports.view'
  ))
  or (r.name = 'Class Teacher' and p.key in (
    'assignments.manage','reports.view'
  ))
  or (r.name = 'Teacher' and p.key in (
    'assignments.manage','examinations.manage'
  ))
  or (r.name = 'Accountant' and p.key in (
    'fees.collect','fees.refund','reports.view','reports.export'
  ))
  or (r.name = 'HR Manager' and p.key in (
    'staff.manage','payroll.manage','reports.view','reports.export'
  ))
  or (r.name = 'Librarian' and p.key in ('library.manage','reports.view'))
  or (r.name = 'Transport Manager' and p.key in ('transport.manage','reports.view'))
  or (r.name = 'Receptionist' and p.key in ('admissions.manage','frontoffice.manage','reports.view'))
on conflict do nothing;

delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id and rp.permission_id = p.id
  and (
    (r.name in ('Teacher', 'Class Teacher') and p.key in ('students.view','attendance.view','attendance.mark'))
    or (r.name = 'Accountant' and p.key = 'students.view')
    or (r.name in ('Librarian', 'Transport Manager') and p.key = 'students.view')
  );

create or replace function public.has_permission(permission_key text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles pr
    where pr.id = auth.uid() and pr.active
  ) and (
    exists (
      select 1
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions p on p.id = rp.permission_id
      where ur.user_id = auth.uid() and p.key = permission_key
    )
    or exists (
      select 1 from public.user_roles ur
      join public.roles r on r.id = ur.role_id
      where ur.user_id = auth.uid() and r.name = 'Super Admin'
    )
  );
$$;

create or replace function public.prevent_self_profile_privilege_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() = old.id and new.active is distinct from old.active then
    raise exception 'users cannot change their own account status';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_active_status on public.profiles;
create trigger protect_profile_active_status
  before update on public.profiles
  for each row execute function public.prevent_self_profile_privilege_change();

create or replace function public.admin_dashboard_summary()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_timezone text;
  v_today date;
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and active
  ) then
    raise exception 'authentication required';
  end if;

  select coalesce(timezone, 'Asia/Kolkata') into v_timezone
  from public.school_settings where id = 1;
  v_timezone := coalesce(v_timezone, 'Asia/Kolkata');
  v_today := (now() at time zone v_timezone)::date;
  v_start := v_today::timestamp at time zone v_timezone;
  v_end := (v_today + 1)::timestamp at time zone v_timezone;

  select jsonb_build_object(
    'students_total', case when public.has_permission('students.view')
      then (select count(*) from public.students) else null end,
    'students_active', case when public.has_permission('students.view')
      then (select count(*) from public.students where status = 'active') else null end,
    'staff_total', case when public.has_permission('staff.manage') or public.has_permission('students.view')
      then (select count(*) from public.employees where employment_status = 'active') else null end,
    'classes_total', case when public.has_permission('students.view')
      then (select count(*) from public.classes where active) else null end,
    'attendance_today', case when public.has_permission('attendance.view') or public.has_permission('attendance.mark')
      then (select count(*) from public.student_attendance where attendance_date = v_today) else null end,
    'present_today', case when public.has_permission('attendance.view') or public.has_permission('attendance.mark')
      then (select count(*) from public.student_attendance where attendance_date = v_today and status = 'present') else null end,
    'absent_today', case when public.has_permission('attendance.view') or public.has_permission('attendance.mark')
      then (select count(*) from public.student_attendance where attendance_date = v_today and status = 'absent') else null end,
    'late_today', case when public.has_permission('attendance.view') or public.has_permission('attendance.mark')
      then (select count(*) from public.student_attendance where attendance_date = v_today and status = 'late') else null end,
    'fee_collection_today', case when public.has_permission('fees.collect')
      then (select coalesce(sum(amount), 0) from public.payments where status = 'completed' and paid_at >= v_start and paid_at < v_end) else null end,
    'fees_outstanding', case when public.has_permission('fees.collect')
      then (select coalesce(sum(total_amount - paid_amount), 0) from public.fee_invoices where status <> 'paid') else null end,
    'pending_admissions', case when public.has_permission('admissions.manage')
      then (select count(*) from public.admission_applications where status in ('application_submitted','documents_pending','under_review')) else null end,
    'upcoming_examinations', case when public.has_permission('examinations.manage') or public.has_permission('results.publish')
      then (select count(*) from public.examinations where start_date >= v_today and status <> 'cancelled') else null end,
    'attendance_trend', case when public.has_permission('attendance.view') or public.has_permission('attendance.mark')
      then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'date', d.day,
          'present', coalesce(a.present, 0),
          'absent', coalesce(a.absent, 0)
        ) order by d.day), '[]'::jsonb)
        from generate_series(v_today - 6, v_today, interval '1 day') as d(day)
        left join lateral (
          select count(*) filter (where status = 'present') as present,
                 count(*) filter (where status = 'absent') as absent
          from public.student_attendance
          where attendance_date = d.day::date
        ) a on true
      ) else '[]'::jsonb end,
    'class_distribution', case when public.has_permission('students.view')
      then (
        select coalesce(jsonb_agg(jsonb_build_object('class', c.name, 'students', x.total) order by c.level), '[]'::jsonb)
        from public.classes c
        left join lateral (
          select count(*) as total from public.students s where s.class_id = c.id and s.status = 'active'
        ) x on true
        where c.active
      ) else '[]'::jsonb end
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_dashboard_summary() from public;
grant execute on function public.admin_dashboard_summary() to authenticated;
