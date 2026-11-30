drop policy if exists "authorized read enquiries" on public.admission_enquiries;
create policy "authorized read enquiries" on public.admission_enquiries for select using (
  public.has_permission('admissions.manage') or public.has_permission('students.view')
);

drop policy if exists "authorized manage enquiries" on public.admission_enquiries;
create policy "authorized manage enquiries" on public.admission_enquiries for all
  using (public.has_permission('admissions.manage') or public.has_permission('students.create'))
  with check (public.has_permission('admissions.manage') or public.has_permission('students.create'));

drop policy if exists "authorized read applications" on public.admission_applications;
create policy "authorized read applications" on public.admission_applications for select using (
  public.has_permission('admissions.manage') or public.has_permission('students.view')
);

drop policy if exists "authorized manage applications" on public.admission_applications;
create policy "authorized manage applications" on public.admission_applications for all
  using (public.has_permission('admissions.manage') or public.has_permission('students.create'))
  with check (public.has_permission('admissions.manage') or public.has_permission('students.create'));

create unique index if not exists admission_applications_one_per_enquiry
  on public.admission_applications (enquiry_id)
  where enquiry_id is not null;

create or replace function public.update_admission_enquiry_status(
  p_enquiry_id uuid,
  p_status text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_status text;
begin
  if auth.uid() is null or not (
    public.has_permission('admissions.manage')
    or public.has_permission('students.create')
  ) then
    raise exception 'permission denied';
  end if;

  if p_status not in (
    'new','contacted','application_submitted','documents_pending',
    'under_review','approved','rejected','admitted'
  ) then
    raise exception 'invalid admission status';
  end if;

  select status into v_old_status
  from public.admission_enquiries
  where id = p_enquiry_id
  for update;

  if not found then
    raise exception 'admission enquiry not found';
  end if;

  update public.admission_enquiries
  set status = p_status, updated_at = now()
  where id = p_enquiry_id;

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    'admission_enquiry_status_changed',
    'admission_enquiries',
    p_enquiry_id::text,
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_status)
  );
end;
$$;

create or replace function public.create_admission_application_from_enquiry(
  p_enquiry_id uuid
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enquiry public.admission_enquiries%rowtype;
  v_application_id uuid;
begin
  if auth.uid() is null or not (
    public.has_permission('admissions.manage')
    or public.has_permission('students.create')
  ) then
    raise exception 'permission denied';
  end if;

  select * into v_enquiry
  from public.admission_enquiries
  where id = p_enquiry_id
  for update;

  if not found then
    raise exception 'admission enquiry not found';
  end if;

  if v_enquiry.status in ('application_submitted','documents_pending','under_review','approved','rejected','admitted') then
    raise exception 'this enquiry has already entered the application stage';
  end if;

  insert into public.admission_applications (
    enquiry_id, student_name, status
  )
  values (
    v_enquiry.id, v_enquiry.student_name, 'application_submitted'
  )
  returning id into v_application_id;

  update public.admission_enquiries
  set status = 'application_submitted', updated_at = now()
  where id = v_enquiry.id;

  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values (
    auth.uid(),
    'admission_application_created',
    'admission_applications',
    v_application_id::text,
    jsonb_build_object('enquiry_id', v_enquiry.id, 'student_name', v_enquiry.student_name)
  );

  return v_application_id;
end;
$$;

revoke all on function public.update_admission_enquiry_status(uuid, text) from public;
revoke all on function public.create_admission_application_from_enquiry(uuid) from public;
grant execute on function public.update_admission_enquiry_status(uuid, text) to authenticated;
grant execute on function public.create_admission_application_from_enquiry(uuid) to authenticated;
