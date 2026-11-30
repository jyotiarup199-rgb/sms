alter table public.students
  add column if not exists blood_group text,
  add column if not exists address text,
  add column if not exists emergency_contact text,
  add column if not exists previous_school text,
  add column if not exists admission_date date,
  add column if not exists roll_number text,
  add column if not exists profile_photo_url text;

create table if not exists public.admission_enquiries (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  guardian_name text,
  phone text,
  email text,
  class_applied text,
  source text,
  status text not null default 'new',
  notes text,
  follow_up_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admission_enquiry_status check (status in ('new','contacted','application_submitted','documents_pending','under_review','approved','rejected','admitted'))
);

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references public.admission_enquiries(id),
  academic_year_id uuid references public.academic_years(id),
  student_name text not null,
  date_of_birth date,
  gender text,
  class_id uuid references public.classes(id),
  section_id uuid references public.sections(id),
  parent_id uuid references public.parents(id),
  status text not null default 'application_submitted',
  documents_verified boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admission_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  document_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  verified boolean not null default false,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.student_documents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  document_name text not null,
  document_type text,
  storage_path text not null,
  verified boolean not null default false,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  category text,
  practical boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.class_subjects (
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  mandatory boolean not null default true,
  primary key (class_id, subject_id)
);

create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null,
  class_id uuid not null references public.classes(id) on delete cascade,
  section_id uuid references public.sections(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id),
  unique (employee_id, class_id, section_id, subject_id, academic_year_id)
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  employee_id text not null unique,
  first_name text not null,
  last_name text,
  email text,
  phone text,
  designation text,
  department text,
  joining_date date,
  employment_status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teacher_assignments
  drop constraint if exists teacher_assignments_employee_id_fkey,
  add constraint teacher_assignments_employee_id_fkey
  foreign key (employee_id) references public.employees(id) on delete cascade;

create table if not exists public.student_academic_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id),
  class_id uuid not null references public.classes(id),
  section_id uuid references public.sections(id),
  roll_number text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (student_id, academic_year_id)
);

create table if not exists public.student_status_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  from_status text,
  to_status text not null,
  reason text,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  table_name text,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

alter table public.admission_enquiries enable row level security;
alter table public.admission_applications enable row level security;
alter table public.admission_documents enable row level security;
alter table public.student_documents enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.employees enable row level security;
alter table public.student_academic_history enable row level security;
alter table public.student_status_history enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "authorized read enquiries" on public.admission_enquiries;
create policy "authorized read enquiries" on public.admission_enquiries for select using (public.has_permission('students.view'));
drop policy if exists "authorized manage enquiries" on public.admission_enquiries;
create policy "authorized manage enquiries" on public.admission_enquiries for all
  using (public.has_permission('students.create')) with check (public.has_permission('students.create'));

drop policy if exists "authorized read applications" on public.admission_applications;
create policy "authorized read applications" on public.admission_applications for select using (public.has_permission('students.view'));
drop policy if exists "authorized manage applications" on public.admission_applications;
create policy "authorized manage applications" on public.admission_applications for all
  using (public.has_permission('students.create')) with check (public.has_permission('students.create'));

drop policy if exists "authorized read documents" on public.student_documents;
create policy "authorized read documents" on public.student_documents for select using (
  public.has_permission('students.view')
  or exists (
    select 1 from public.students s
    where s.id::text = public.student_documents.student_id::text
      and s.profile_id::text = auth.uid()::text
  )
);
drop policy if exists "authorized manage student docs" on public.student_documents;
create policy "authorized manage student docs" on public.student_documents for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "authenticated read subjects" on public.subjects;
create policy "authenticated read subjects" on public.subjects for select using (auth.uid() is not null);
drop policy if exists "authorized manage subjects" on public.subjects;
create policy "authorized manage subjects" on public.subjects for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "authenticated read class subjects" on public.class_subjects;
create policy "authenticated read class subjects" on public.class_subjects for select using (auth.uid() is not null);
drop policy if exists "authorized manage class subjects" on public.class_subjects;
create policy "authorized manage class subjects" on public.class_subjects for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "authorized read assignments" on public.teacher_assignments;
create policy "authorized read assignments" on public.teacher_assignments for select using (public.has_permission('students.view'));
drop policy if exists "authorized manage assignments" on public.teacher_assignments;
create policy "authorized manage assignments" on public.teacher_assignments for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "authorized read employees" on public.employees;
create policy "authorized read employees" on public.employees for select using (auth.uid() is not null and (profile_id::text = auth.uid()::text or public.has_permission('students.view')));
drop policy if exists "authorized manage employees" on public.employees;
create policy "authorized manage employees" on public.employees for all
  using (public.has_permission('students.update')) with check (public.has_permission('students.update'));

drop policy if exists "authorized read academic history" on public.student_academic_history;
create policy "authorized read academic history" on public.student_academic_history for select using (public.has_permission('students.view'));

drop policy if exists "audit log read" on public.audit_logs;
create policy "audit log read" on public.audit_logs for select using (public.has_permission('settings.manage'));
