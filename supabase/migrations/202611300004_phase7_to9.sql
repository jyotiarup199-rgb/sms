-- Hostel
create table if not exists public.hostels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  active boolean not null default true
);
create table if not exists public.hostel_rooms (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  room_number text not null,
  capacity integer not null check (capacity > 0),
  unique(hostel_id, room_number)
);
create table if not exists public.hostel_beds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.hostel_rooms(id) on delete cascade,
  bed_number text not null,
  occupied boolean not null default false,
  unique(room_id, bed_number)
);
create table if not exists public.hostel_allocations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  bed_id uuid not null references public.hostel_beds(id),
  allocated_at date not null default current_date,
  vacated_at date,
  active boolean not null default true
);

-- Inventory
create table if not exists public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.inventory_categories(id),
  name text not null,
  sku text unique,
  quantity numeric(12,2) not null default 0 check (quantity >= 0),
  reorder_level numeric(12,2) not null default 0,
  unit text not null default 'piece'
);
create table if not exists public.stock_transactions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id),
  transaction_type text not null check (transaction_type in ('receive','issue','adjust')),
  quantity numeric(12,2) not null check (quantity > 0),
  remarks text,
  performed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.asset_records (
  id uuid primary key default gen_random_uuid(),
  asset_tag text not null unique,
  name text not null,
  category text,
  purchase_date date,
  purchase_value numeric(12,2),
  status text not null default 'available'
);

-- Discipline
create table if not exists public.discipline_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  incident_type text not null,
  description text not null,
  incident_at timestamptz not null default now(),
  status text not null default 'open',
  recorded_by uuid references auth.users(id)
);
create table if not exists public.counselling_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  summary text not null,
  follow_up_at date,
  counsellor_id uuid references auth.users(id),
  restricted boolean not null default true,
  created_at timestamptz not null default now()
);

-- Front office
create table if not exists public.visitors (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  purpose text,
  person_to_meet text,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  recorded_by uuid references auth.users(id)
);
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  purpose text,
  appointment_at timestamptz not null,
  status text not null default 'scheduled',
  created_at timestamptz not null default now()
);

-- Certificates
create table if not exists public.document_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  template jsonb not null default '{}'::jsonb,
  active boolean not null default true
);
create table if not exists public.student_certificates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  template_id uuid references public.document_templates(id),
  certificate_number text not null unique,
  certificate_type text not null,
  issued_at timestamptz not null default now(),
  issued_by uuid references auth.users(id),
  payload jsonb not null default '{}'::jsonb
);

-- Public website CMS
create table if not exists public.website_pages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  content jsonb not null default '{}'::jsonb,
  seo_title text,
  seo_description text,
  published boolean not null default false,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.website_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references public.website_pages(id) on delete cascade,
  section_key text not null,
  content jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  published boolean not null default true,
  unique(page_id, section_key)
);
create table if not exists public.website_gallery (
  id uuid primary key default gen_random_uuid(),
  title text,
  storage_path text not null,
  alt_text text,
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.website_news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  body text not null,
  storage_path text,
  published boolean not null default false,
  publish_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.website_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  start_at timestamptz not null,
  end_at timestamptz,
  location text,
  published boolean not null default false
);
create table if not exists public.website_faculty_profiles (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employees(id),
  display_name text not null,
  designation text,
  qualification text,
  biography text,
  photo_path text,
  published boolean not null default true
);
create table if not exists public.website_downloads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  storage_path text not null,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- Payroll and school events
create table if not exists public.salary_structures (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  base_salary numeric(12,2) not null check (base_salary >= 0),
  effective_from date not null,
  effective_to date,
  active boolean not null default true
);
create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  status text not null default 'draft',
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(period_start, period_end)
);
create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  gross_amount numeric(12,2) not null,
  deductions numeric(12,2) not null default 0,
  net_amount numeric(12,2) not null,
  unique(payroll_run_id, employee_id)
);
create table if not exists public.school_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  event_type text,
  start_at timestamptz not null,
  end_at timestamptz,
  published boolean not null default true
);

alter table public.hostels enable row level security;
alter table public.hostel_rooms enable row level security;
alter table public.hostel_beds enable row level security;
alter table public.hostel_allocations enable row level security;
alter table public.inventory_categories enable row level security;
alter table public.inventory_items enable row level security;
alter table public.stock_transactions enable row level security;
alter table public.asset_records enable row level security;
alter table public.discipline_records enable row level security;
alter table public.counselling_records enable row level security;
alter table public.visitors enable row level security;
alter table public.appointments enable row level security;
alter table public.document_templates enable row level security;
alter table public.student_certificates enable row level security;
alter table public.website_pages enable row level security;
alter table public.website_sections enable row level security;
alter table public.website_gallery enable row level security;
alter table public.website_news enable row level security;
alter table public.website_events enable row level security;
alter table public.website_faculty_profiles enable row level security;
alter table public.website_downloads enable row level security;
alter table public.salary_structures enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payslips enable row level security;
alter table public.school_events enable row level security;

create policy "authorized hostel access" on public.hostels for all using (public.has_permission('students.view')) with check (public.has_permission('students.update'));
create policy "authorized inventory access" on public.inventory_items for all using (public.has_permission('students.view')) with check (public.has_permission('students.update'));
create policy "restricted discipline access" on public.discipline_records for all using (public.has_permission('students.view')) with check (public.has_permission('students.update'));
create policy "restricted counselling access" on public.counselling_records for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "authorized front office access" on public.visitors for all using (public.has_permission('students.view')) with check (public.has_permission('students.create'));
create policy "authorized certificate access" on public.student_certificates for all using (public.has_permission('students.update')) with check (public.has_permission('students.update'));
create policy "public read published pages" on public.website_pages for select using (published);
create policy "cms manage pages" on public.website_pages for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "public read published news" on public.website_news for select using (published);
create policy "cms manage news" on public.website_news for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "public read events" on public.website_events for select using (published);
create policy "cms manage events" on public.website_events for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "public read gallery" on public.website_gallery for select using (published);
create policy "cms manage gallery" on public.website_gallery for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "public read faculty" on public.website_faculty_profiles for select using (published);
create policy "cms manage faculty" on public.website_faculty_profiles for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy "public read downloads" on public.website_downloads for select using (published);
create policy "cms manage downloads" on public.website_downloads for all using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
