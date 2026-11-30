drop policy if exists "settings managers read all profiles" on public.profiles;
create policy "settings managers read all profiles" on public.profiles for select
  using (public.has_permission('settings.manage'));

create or replace function public.admin_assert_settings_manager()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_permission('settings.manage') then
    raise exception 'permission denied';
  end if;
end;
$$;

create or replace function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  full_name text,
  phone text,
  active boolean,
  last_login_at timestamptz,
  role_ids uuid[]
)
language plpgsql stable security definer set search_path = public
as $$
begin
  perform public.admin_assert_settings_manager();
  return query
  select pr.id, au.email::text, pr.full_name, pr.phone, pr.active, coalesce(pr.last_login_at, au.last_sign_in_at),
    coalesce(array_agg(ur.role_id) filter (where ur.role_id is not null), '{}'::uuid[])
  from public.profiles pr
  join auth.users au on au.id = pr.id
  left join public.user_roles ur on ur.user_id = pr.id
  group by pr.id, au.email, pr.full_name, pr.phone, pr.active, pr.last_login_at, au.last_sign_in_at
  order by coalesce(pr.full_name, au.email), au.email;
end;
$$;

create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role_id uuid,
  p_assign boolean
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_role_name text;
  v_active_super_admins integer;
begin
  perform public.admin_assert_settings_manager();
  if p_user_id is null or p_role_id is null or p_assign is null then
    raise exception 'user, role, and assignment state are required';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'account profile not found';
  end if;
  select name into v_role_name from public.roles where id = p_role_id;
  if not found then raise exception 'role not found'; end if;
  if p_assign and v_role_name = 'Super Admin' and not exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.name = 'Super Admin'
  ) then
    raise exception 'only a Super Admin can assign the Super Admin role';
  end if;
  if auth.uid() = p_user_id and not p_assign then
    raise exception 'you cannot remove your own role';
  end if;
  if p_assign then
    insert into public.user_roles(user_id, role_id) values (p_user_id, p_role_id)
    on conflict do nothing;
  else
    if v_role_name = 'Super Admin' then
      perform pg_advisory_xact_lock(hashtext('school-super-admin-guard'));
      select count(*) into v_active_super_admins
      from public.user_roles ur
      join public.profiles pr on pr.id = ur.user_id and pr.active
      join public.roles r on r.id = ur.role_id and r.name = 'Super Admin';
      if v_active_super_admins <= 1 then
        raise exception 'the last active Super Admin role cannot be removed';
      end if;
    end if;
    delete from public.user_roles where user_id = p_user_id and role_id = p_role_id;
  end if;
end;
$$;

create or replace function public.admin_set_profile_active(
  p_user_id uuid,
  p_active boolean
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_is_super_admin boolean;
  v_active_super_admins integer;
begin
  perform public.admin_assert_settings_manager();
  if p_user_id is null or p_active is null then
    raise exception 'account and active state are required';
  end if;
  if auth.uid() = p_user_id and not p_active then
    raise exception 'you cannot deactivate your own account';
  end if;
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id and r.name = 'Super Admin'
    where ur.user_id = p_user_id
  ) into v_is_super_admin;
  if v_is_super_admin and not p_active then
    perform pg_advisory_xact_lock(hashtext('school-super-admin-guard'));
    select count(*) into v_active_super_admins
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id and r.name = 'Super Admin'
    join public.profiles pr on pr.id = ur.user_id and pr.active
    where ur.user_id <> p_user_id;
    if v_active_super_admins = 0 then
      raise exception 'the last active Super Admin account cannot be deactivated';
    end if;
  end if;
  update public.profiles set active = p_active, updated_at = now() where id = p_user_id;
  if not found then raise exception 'account profile not found'; end if;
end;
$$;

create or replace function public.admin_set_role_permission(
  p_role_id uuid,
  p_permission_id uuid,
  p_enabled boolean
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_role_name text;
begin
  perform public.admin_assert_settings_manager();
  if p_role_id is null or p_permission_id is null or p_enabled is null then
    raise exception 'role, permission, and enabled state are required';
  end if;
  select name into v_role_name from public.roles where id = p_role_id;
  if not found then raise exception 'role not found'; end if;
  if not exists (select 1 from public.permissions where id = p_permission_id) then
    raise exception 'permission not found';
  end if;
  if v_role_name = 'Super Admin' then
    raise exception 'Super Admin permissions are immutable';
  end if;
  if p_enabled then
    insert into public.role_permissions(role_id, permission_id)
    values (p_role_id, p_permission_id) on conflict do nothing;
  else
    delete from public.role_permissions
    where role_id = p_role_id and permission_id = p_permission_id;
  end if;
end;
$$;

create or replace function public.admin_create_role(
  p_name text,
  p_description text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_role_id uuid;
begin
  perform public.admin_assert_settings_manager();
  if p_name is null or length(trim(p_name)) not between 2 and 80 then
    raise exception 'role name must be between 2 and 80 characters';
  end if;
  if lower(trim(p_name)) = 'super admin' or length(coalesce(p_description, '')) > 300 then
    raise exception 'invalid role details';
  end if;
  insert into public.roles(name, description)
  values (trim(p_name), nullif(trim(p_description), ''))
  returning id into v_role_id;
  return v_role_id;
exception
  when unique_violation then raise exception 'a role with this name already exists';
end;
$$;

revoke all on function public.admin_assert_settings_manager() from public;
revoke all on function public.admin_list_users() from public;
revoke all on function public.admin_set_user_role(uuid, uuid, boolean) from public;
revoke all on function public.admin_set_profile_active(uuid, boolean) from public;
revoke all on function public.admin_set_role_permission(uuid, uuid, boolean) from public;
revoke all on function public.admin_create_role(text, text) from public;
grant execute on function public.admin_assert_settings_manager() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_user_role(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_set_profile_active(uuid, boolean) to authenticated;
grant execute on function public.admin_set_role_permission(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_create_role(text, text) to authenticated;
