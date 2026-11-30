create extension if not exists "pgcrypto";

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  primary key (user_id, role_id)
);

create table if not exists public.school_settings (
  id smallint primary key default 1 check (id = 1),
  school_name text not null default 'North Valley Academy',
  address text,
  phone text,
  email text,
  timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR',
  date_format text not null default 'DD/MM/YYYY',
  logo_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint academic_year_dates check (end_date > start_date)
);

create unique index if not exists one_active_academic_year
  on public.academic_years (is_active) where is_active;

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level integer not null,
  active boolean not null default true,
  unique (name)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  name text not null,
  capacity integer check (capacity is null or capacity > 0),
  unique (class_id, name)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  student_id text not null unique,
  admission_number text not null unique,
  first_name text not null,
  last_name text,
  date_of_birth date,
  gender text,
  status text not null default 'active',
  class_id uuid references public.classes(id),
  section_id uuid references public.sections(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.parents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.student_guardians (
  student_id uuid not null references public.students(id) on delete cascade,
  parent_id uuid not null references public.parents(id) on delete cascade,
  relationship text,
  primary_contact boolean not null default false,
  primary key (student_id, parent_id)
);

create or replace function public.has_permission(permission_key text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = auth.uid()
      and p.key = permission_key
  ) or exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.name = 'Super Admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

insert into public.roles (name, description) values
  ('Super Admin', 'Complete system access'),
  ('Principal', 'School-wide oversight'),
  ('Teacher', 'Assigned class and subject access'),
  ('Accountant', 'Fees and accounting access'),
  ('Librarian', 'Library access'),
  ('Student', 'Own academic records'),
  ('Parent', 'Linked student records')
on conflict (name) do nothing;

insert into public.permissions (key, description) values
  ('students.view', 'View students'),
  ('students.create', 'Create students'),
  ('students.update', 'Update students'),
  ('students.delete', 'Delete or withdraw students'),
  ('attendance.mark', 'Mark attendance'),
  ('attendance.view', 'View attendance'),
  ('fees.collect', 'Collect fees'),
  ('fees.refund', 'Refund fees'),
  ('results.publish', 'Publish results'),
  ('reports.export', 'Export reports'),
  ('settings.manage', 'Manage school settings')
on conflict (key) do nothing;

alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.school_settings enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.students enable row level security;
alter table public.parents enable row level security;
alter table public.student_guardians enable row level security;

create policy "users read own profile" on public.profiles
  for select using (id = auth.uid() or public.has_permission('students.view'));
create policy "users update own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "staff read role metadata" on public.roles for select using (auth.uid() is not null);
create policy "staff read permissions" on public.permissions for select using (auth.uid() is not null);
create policy "staff read role permissions" on public.role_permissions for select using (auth.uid() is not null);
create policy "staff read own roles" on public.user_roles for select using (user_id = auth.uid() or public.has_permission('settings.manage'));

create policy "authenticated read school settings" on public.school_settings for select using (auth.uid() is not null);
create policy "authorized manage school settings" on public.school_settings for all
  using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));

create policy "authenticated read academic years" on public.academic_years for select using (auth.uid() is not null);
create policy "authorized manage academic years" on public.academic_years for all
  using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));

create policy "authenticated read classes" on public.classes for select using (auth.uid() is not null);
create policy "authorized manage classes" on public.classes for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

create policy "authenticated read sections" on public.sections for select using (auth.uid() is not null);
create policy "authorized manage sections" on public.sections for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

create policy "student own record" on public.students for select
  using (
    profile_id = auth.uid()
    or exists (
      select 1 from public.student_guardians sg
      join public.parents p on p.id = sg.parent_id
      where sg.student_id = students.id and p.profile_id = auth.uid()
    )
    or public.has_permission('students.view')
  );
create policy "authorized create students" on public.students for insert
  with check (public.has_permission('students.create'));
create policy "authorized update students" on public.students for update
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

create policy "parent own guardian records" on public.parents for select
  using (
    profile_id = auth.uid()
    or public.has_permission('students.view')
  );
