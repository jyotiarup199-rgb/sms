-- Demo data is isolated by DEMO identifiers and can be re-run safely.
-- Apply migrations 001-009, create an Auth user, assign it Super Admin, then run this in Supabase SQL Editor.
begin;

do $$
declare
  v_admin uuid;
  v_parent_profile uuid;
  v_year uuid;
  v_class uuid;
  v_section uuid;
  v_math uuid;
  v_english uuid;
  v_teacher uuid;
  v_accountant uuid;
  v_librarian uuid;
  v_student_one uuid;
  v_student_two uuid;
  v_parent uuid;
  v_fee_category uuid;
  v_fee_structure uuid;
  v_exam uuid;
  v_exam_schedule uuid;
  v_scheme uuid;
  v_book_category uuid;
  v_book uuid;
  v_copy uuid;
  v_driver uuid;
  v_vehicle uuid;
  v_route uuid;
  v_period_one uuid;
  v_period_two uuid;
  v_room uuid;
  v_timetable uuid;
  v_payroll_run uuid;
  v_leave_type uuid;
  v_inventory_category uuid;
  v_inventory_item uuid;
  v_hostel uuid;
  v_hostel_room uuid;
  v_hostel_bed uuid;
  v_account uuid;
  v_period_start date;
  v_period_end date;
begin
  select u.id into v_admin
  from auth.users u
  join public.profiles p on p.id = u.id and p.active
  join public.user_roles ur on ur.user_id = u.id
  join public.roles r on r.id = ur.role_id and r.name = 'Super Admin'
  order by u.created_at
  limit 1;
  if v_admin is null then
    raise exception 'Create an active Supabase Auth user and assign Super Admin before running this demo seed.';
  end if;
  if to_regclass('public.employee_attendance') is null
    or not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'employees' and column_name = 'qualification'
    ) then
    raise exception 'Apply migration 007_operational_modules.sql successfully before running the demo seed.';
  end if;

  select id into v_parent_profile
  from auth.users
  where lower(email) = 'demo.parent@northvalley.example'
  limit 1;

  select id into v_year from public.academic_years where name = 'DEMO 2026-27' limit 1;
  if v_year is null then
    insert into public.academic_years(name, start_date, end_date, is_active)
    values ('DEMO 2026-27', date '2026-04-01', date '2027-03-31',
      not exists (select 1 from public.academic_years where is_active))
    returning id into v_year;
  end if;

  insert into public.classes(name, level, active) values ('DEMO Class 5', 5, true)
  on conflict (name) do update set active = true returning id into v_class;
  insert into public.sections(class_id, name, capacity) values (v_class, 'DEMO A', 30)
  on conflict (class_id, name) do update set capacity = excluded.capacity returning id into v_section;

  insert into public.subjects(name, code, category, active) values ('DEMO Mathematics', 'DEMO-MATH', 'Core', true)
  on conflict (code) do update set name = excluded.name, active = true returning id into v_math;
  insert into public.subjects(name, code, category, active) values ('DEMO English', 'DEMO-ENG', 'Core', true)
  on conflict (code) do update set name = excluded.name, active = true returning id into v_english;
  insert into public.class_subjects(class_id, subject_id, mandatory) values
    (v_class, v_math, true), (v_class, v_english, true)
  on conflict do nothing;

  insert into public.employees(employee_id, first_name, last_name, email, department, designation,
    qualification, experience_years, joining_date, employment_status)
  values ('DEMO-TCH-001', 'Aarav', 'Sharma', 'aarav.sharma@demo.invalid', 'Academics', 'Mathematics Teacher',
    'M.Sc Mathematics', 8, date '2020-06-01', 'active')
  on conflict (employee_id) do update set employment_status = 'active' returning id into v_teacher;
  insert into public.employees(employee_id, first_name, last_name, email, department, designation,
    qualification, experience_years, joining_date, employment_status)
  values ('DEMO-ACC-001', 'Mira', 'Das', 'mira.das@demo.invalid', 'Finance', 'Accountant',
    'B.Com', 6, date '2021-04-01', 'active')
  on conflict (employee_id) do update set employment_status = 'active' returning id into v_accountant;
  insert into public.employees(employee_id, first_name, last_name, email, department, designation,
    qualification, experience_years, joining_date, employment_status)
  values ('DEMO-LIB-001', 'Rohan', 'Borah', 'rohan.borah@demo.invalid', 'Library', 'Librarian',
    'M.Lib', 5, date '2022-01-10', 'active')
  on conflict (employee_id) do update set employment_status = 'active' returning id into v_librarian;

  insert into public.teacher_assignments(employee_id, class_id, section_id, subject_id, academic_year_id)
  select v_teacher, v_class, v_section, v_math, v_year
  where not exists (select 1 from public.teacher_assignments
    where employee_id = v_teacher and class_id = v_class and section_id = v_section
      and subject_id = v_math and academic_year_id = v_year);

  insert into public.students(student_id, admission_number, first_name, last_name, date_of_birth,
    gender, status, class_id, section_id, admission_date, roll_number, address, blood_group)
  values ('DEMO-STU-001', 'DEMO-ADM-001', 'Ananya', 'Borah', date '2016-05-14',
    'Female', 'active', v_class, v_section, date '2022-04-04', '05-A-01',
    'Demo Lane, Guwahati', 'O+')
  on conflict (student_id) do update set class_id = excluded.class_id, section_id = excluded.section_id, status = 'active'
  returning id into v_student_one;
  insert into public.students(student_id, admission_number, first_name, last_name, date_of_birth,
    gender, status, class_id, section_id, admission_date, roll_number, address, blood_group)
  values ('DEMO-STU-002', 'DEMO-ADM-002', 'Kabir', 'Ahmed', date '2016-08-21',
    'Male', 'active', v_class, v_section, date '2022-04-04', '05-A-02',
    'Demo Road, Guwahati', 'B+')
  on conflict (student_id) do update set class_id = excluded.class_id, section_id = excluded.section_id, status = 'active'
  returning id into v_student_two;

  select id into v_parent from public.parents where phone = '+919900000001' limit 1;
  if v_parent is null then
    insert into public.parents(profile_id, full_name, phone, email)
    values (v_parent_profile, 'Demo Parent', '+919900000001', 'demo.parent@northvalley.example')
    returning id into v_parent;
  elsif v_parent_profile is not null then
    update public.parents set profile_id = v_parent_profile, email = 'demo.parent@northvalley.example'
    where id = v_parent and (profile_id is null or profile_id = v_parent_profile);
  end if;
  insert into public.student_guardians(student_id, parent_id, relationship, primary_contact)
  values (v_student_one, v_parent, 'Parent', true), (v_student_two, v_parent, 'Parent', true)
  on conflict do nothing;
  insert into public.student_academic_history(student_id, academic_year_id, class_id, section_id, roll_number)
  values (v_student_one, v_year, v_class, v_section, '05-A-01'),
         (v_student_two, v_year, v_class, v_section, '05-A-02')
  on conflict (student_id, academic_year_id) do update
    set class_id = excluded.class_id, section_id = excluded.section_id, roll_number = excluded.roll_number;

  insert into public.admission_enquiries(student_name, guardian_name, phone, email, class_applied,
    source, status, notes, created_by)
  select 'Demo Applicant', 'Demo Guardian', '+919900000099', 'applicant@demo.invalid',
    'DEMO Class 5', 'Website', 'contacted', 'Demo enquiry for admissions workflow.', v_admin
  where not exists (select 1 from public.admission_enquiries where phone = '+919900000099');

  insert into public.student_attendance(student_id, academic_year_id, class_id, section_id,
    attendance_date, session, status, remarks, marked_by)
  values
    (v_student_one, v_year, v_class, v_section, current_date, 'full_day', 'present', 'Demo attendance', v_admin),
    (v_student_two, v_year, v_class, v_section, current_date, 'full_day', 'absent', 'Demo absence alert', v_admin)
  on conflict (student_id, attendance_date, session) do update
    set status = excluded.status, remarks = excluded.remarks, marked_by = excluded.marked_by;

  insert into public.employee_attendance(employee_id, attendance_date, status, check_in, check_out, marked_by)
  values (v_teacher, current_date, 'present', time '08:15', time '16:00', v_admin),
         (v_accountant, current_date, 'late', time '08:45', time '16:00', v_admin),
         (v_librarian, current_date, 'present', time '08:20', time '16:00', v_admin)
  on conflict (employee_id, attendance_date) do update
    set status = excluded.status, check_in = excluded.check_in, check_out = excluded.check_out, marked_by = excluded.marked_by;

  insert into public.periods(name, start_time, end_time, sort_order, is_break)
  select 'DEMO Period 1', time '09:00', time '09:45', 1, false
  where not exists (select 1 from public.periods where name = 'DEMO Period 1');
  select id into v_period_one from public.periods where name = 'DEMO Period 1' limit 1;
  insert into public.periods(name, start_time, end_time, sort_order, is_break)
  select 'DEMO Period 2', time '09:50', time '10:35', 2, false
  where not exists (select 1 from public.periods where name = 'DEMO Period 2');
  select id into v_period_two from public.periods where name = 'DEMO Period 2' limit 1;
  insert into public.classrooms(name, capacity, active) values ('DEMO Room 5A', 32, true)
  on conflict (name) do update set active = true returning id into v_room;

  select id into v_timetable from public.timetables
  where academic_year_id = v_year and class_id = v_class and section_id = v_section and name = 'DEMO Weekly timetable'
  limit 1;
  if v_timetable is null then
    insert into public.timetables(academic_year_id, class_id, section_id, name, published)
    values (v_year, v_class, v_section, 'DEMO Weekly timetable', true) returning id into v_timetable;
  end if;
  insert into public.timetable_entries(timetable_id, period_id, weekday, subject_id, employee_id, classroom_id)
  values
    (v_timetable, v_period_one, 1, v_math, v_teacher, v_room),
    (v_timetable, v_period_two, 1, v_english, v_teacher, v_room)
  on conflict (timetable_id, period_id, weekday) do update
    set subject_id = excluded.subject_id, employee_id = excluded.employee_id, classroom_id = excluded.classroom_id;

  select id into v_scheme from public.grading_schemes where active limit 1;
  if v_scheme is null then
    insert into public.grading_schemes(name, active) values ('DEMO Standard Grading', true) returning id into v_scheme;
  end if;
  if not exists (select 1 from public.grade_scales where scheme_id = v_scheme) then
    insert into public.grade_scales(scheme_id, grade, minimum_percentage, maximum_percentage, grade_point)
    values (v_scheme, 'A', 80, 100, 4), (v_scheme, 'B', 65, 79.99, 3),
      (v_scheme, 'C', 50, 64.99, 2), (v_scheme, 'D', 35, 49.99, 1),
      (v_scheme, 'F', 0, 34.99, 0);
  end if;
  select id into v_exam from public.examinations
  where name = 'DEMO Term 1 Assessment' and academic_year_id = v_year limit 1;
  if v_exam is null then
    insert into public.examinations(name, category, academic_year_id, start_date, end_date, status)
    values ('DEMO Term 1 Assessment', 'Periodic Test', v_year, current_date - 7, current_date - 5, 'published')
    returning id into v_exam;
  end if;
  select id into v_exam_schedule from public.exam_schedules
  where examination_id = v_exam and class_id = v_class and subject_id = v_math limit 1;
  if v_exam_schedule is null then
    insert into public.exam_schedules(examination_id, class_id, subject_id, exam_date, maximum_marks, passing_marks)
    values (v_exam, v_class, v_math, current_date - 6, 100, 35)
    returning id into v_exam_schedule;
  end if;
  insert into public.student_marks(schedule_id, student_id, obtained_marks, status, entered_by)
  values (v_exam_schedule, v_student_one, 86, 'present', v_admin),
         (v_exam_schedule, v_student_two, 74, 'present', v_admin)
  on conflict (schedule_id, student_id) do update
    set obtained_marks = excluded.obtained_marks, status = excluded.status, entered_by = excluded.entered_by;
  insert into public.published_results(examination_id, student_id, total_marks, percentage, grade, pass_status, published_by)
  values (v_exam, v_student_one, 86, 86, 'A', true, v_admin),
         (v_exam, v_student_two, 74, 74, 'B', true, v_admin)
  on conflict (examination_id, student_id) do update
    set total_marks = excluded.total_marks, percentage = excluded.percentage, grade = excluded.grade,
        pass_status = excluded.pass_status, published_by = excluded.published_by, published_at = now();

  insert into public.fee_categories(name, active) values ('DEMO Tuition', true)
  on conflict (name) do update set active = true returning id into v_fee_category;
  select id into v_fee_structure from public.fee_structures
  where name = 'DEMO 2026-27 Class 5 Fees' and academic_year_id = v_year and class_id = v_class limit 1;
  if v_fee_structure is null then
    insert into public.fee_structures(name, academic_year_id, class_id, active)
    values ('DEMO 2026-27 Class 5 Fees', v_year, v_class, true) returning id into v_fee_structure;
  end if;
  insert into public.fee_structure_items(fee_structure_id, category_id, amount, due_date)
  values (v_fee_structure, v_fee_category, 25000, current_date + 14)
  on conflict (fee_structure_id, category_id) do update set amount = excluded.amount, due_date = excluded.due_date;
  insert into public.fee_invoices(invoice_number, student_id, academic_year_id, fee_structure_id,
    due_date, status, total_amount, paid_amount)
  values ('DEMO-INV-001', v_student_one, v_year, v_fee_structure, current_date + 14, 'part_paid', 25000, 12000)
  on conflict (invoice_number) do update
    set total_amount = excluded.total_amount, paid_amount = excluded.paid_amount, status = excluded.status;
  insert into public.fee_invoice_items(invoice_id, description, amount)
  select fi.id, 'DEMO Tuition · Term 1', 25000
  from public.fee_invoices fi
  where fi.invoice_number = 'DEMO-INV-001'
    and not exists (select 1 from public.fee_invoice_items item
      where item.invoice_id = fi.id and item.description = 'DEMO Tuition · Term 1');
  insert into public.payments(receipt_number, invoice_id, amount, method, reference, status, collected_by, paid_at)
  select 'DEMO-RCP-001', id, 12000, 'upi', 'DEMO-UPI-001', 'completed', v_admin, now() - interval '2 days'
  from public.fee_invoices where invoice_number = 'DEMO-INV-001'
  on conflict (receipt_number) do update
    set amount = excluded.amount, status = excluded.status, reference = excluded.reference;
  insert into public.fee_adjustments(invoice_id, amount, reason, approved_by, created_by)
  select fi.id, 2500, 'DEMO approved term adjustment', v_admin, v_admin
  from public.fee_invoices fi
  where fi.invoice_number = 'DEMO-INV-001'
    and not exists (select 1 from public.fee_adjustments adjustment
      where adjustment.invoice_id = fi.id and adjustment.reason = 'DEMO approved term adjustment');
  insert into public.fee_refunds(payment_id, amount, reason, status, approved_by, processed_by)
  select p.id, 1000, 'DEMO sample partial refund', 'completed', v_admin, v_admin
  from public.payments p
  where p.receipt_number = 'DEMO-RCP-001'
    and not exists (select 1 from public.fee_refunds refund
      where refund.payment_id = p.id and refund.reason = 'DEMO sample partial refund');
  update public.fee_invoices fi
  set paid_amount = coalesce((select sum(payment.amount) from public.payments payment
      where payment.invoice_id = fi.id and payment.status = 'completed'), 0)
    - coalesce((select sum(refund.amount) from public.fee_refunds refund
      join public.payments payment on payment.id = refund.payment_id
      where payment.invoice_id = fi.id and refund.status = 'completed'), 0),
    status = 'part_paid'
  where fi.invoice_number = 'DEMO-INV-001';

  insert into public.book_categories(name) values ('DEMO Fiction')
  on conflict (name) do nothing;
  select id into v_book_category from public.book_categories where name = 'DEMO Fiction';
  select id into v_book from public.books where isbn = 'DEMO-ISBN-0001' limit 1;
  if v_book is null then
    insert into public.books(title, isbn, author, publisher, category_id, edition, shelf_location, total_copies)
    values ('The Demo Reading Journey', 'DEMO-ISBN-0001', 'A. Writer', 'School Press',
      v_book_category, 'First', 'DEMO Shelf A1', 2)
    returning id into v_book;
  else
    update public.books set total_copies = 2, category_id = v_book_category where id = v_book;
  end if;
  insert into public.book_copies(book_id, copy_code, available)
  values (v_book, 'DEMO-COPY-001', false), (v_book, 'DEMO-COPY-002', true)
  on conflict (copy_code) do update set available = excluded.available;
  select id into v_copy from public.book_copies where copy_code = 'DEMO-COPY-001';
  if not exists (select 1 from public.book_issues where copy_id = v_copy and borrower_id = v_admin and returned_at is null) then
    insert into public.book_issues(copy_id, borrower_id, issued_at, due_at, fine_amount)
    values (v_copy, v_admin, now() - interval '21 days', now() - interval '7 days', 10);
  end if;
  update public.book_copies set available = false where id = v_copy
    and exists (select 1 from public.book_issues where copy_id = v_copy and returned_at is null);

  insert into public.transport_drivers(full_name, phone, licence_number, licence_expiry, active)
  values ('Demo Driver', '+919900000002', 'DEMO-LIC-001', current_date + 365, true)
  on conflict (licence_number) do update set active = true returning id into v_driver;
  insert into public.vehicles(registration_number, vehicle_type, seating_capacity, active, driver_id,
    insurance_expiry, fitness_expiry, permit_expiry)
  values ('AS01DEMO01', 'School Bus', 32, true, v_driver, current_date + 180, current_date + 120, current_date + 240)
  on conflict (registration_number) do update set active = true, driver_id = excluded.driver_id
  returning id into v_vehicle;
  select id into v_route from public.transport_routes where name = 'DEMO North Route' limit 1;
  if v_route is null then
    insert into public.transport_routes(name, vehicle_id, fee, pickup_time, drop_time)
    values ('DEMO North Route', v_vehicle, 1800, time '07:30', time '15:45') returning id into v_route;
  else
    update public.transport_routes set vehicle_id = v_vehicle, fee = 1800 where id = v_route;
  end if;
  insert into public.transport_route_stops(route_id, stop_name, stop_order, pickup_time, drop_time)
  values (v_route, 'DEMO Market', 1, time '07:30', time '15:45'),
         (v_route, 'DEMO Library Junction', 2, time '07:45', time '15:30')
  on conflict (route_id, stop_order) do update set stop_name = excluded.stop_name,
    pickup_time = excluded.pickup_time, drop_time = excluded.drop_time;
  update public.student_transport_assignments
  set active = false
  where student_id = v_student_one and active and route_id <> v_route;
  insert into public.student_transport_assignments(student_id, route_id, pickup_stop, drop_stop, active)
  values (v_student_one, v_route, 'DEMO Market', 'DEMO Library Junction', true)
  on conflict (student_id, route_id) do update
    set pickup_stop = excluded.pickup_stop, drop_stop = excluded.drop_stop, active = true;

  insert into public.curriculum_units(academic_year_id, class_id, subject_id, title, description, sort_order, created_by)
  values (v_year, v_class, v_math, 'DEMO Fractions and Decimals', 'Compare, add, and apply fractions to everyday problems.', 1, v_admin)
  on conflict (academic_year_id, class_id, subject_id, sort_order) do update
    set title = excluded.title, description = excluded.description;
  if not exists (select 1 from public.lesson_plans where title = 'DEMO Fractions practice' and planned_date = current_date + 1) then
    insert into public.lesson_plans(academic_year_id, class_id, section_id, subject_id, teacher_id,
      title, learning_objectives, planned_date, created_by)
    values (v_year, v_class, v_section, v_math, v_teacher,
      'DEMO Fractions practice', 'Represent equivalent fractions using number lines.', current_date + 1, v_admin);
  end if;
  if not exists (select 1 from public.assignments where title = 'DEMO Fraction worksheet' and class_id = v_class) then
    insert into public.assignments(title, instructions, subject_id, class_id, section_id, teacher_id, due_at)
    values ('DEMO Fraction worksheet', 'Complete questions 1–10 and show each step.', v_math, v_class, v_section, v_teacher, now() + interval '5 days');
  end if;

  insert into public.leave_types(name, paid, annual_balance)
  values ('DEMO Casual Leave', true, 12)
  on conflict (name) do nothing;
  select id into v_leave_type from public.leave_types where name = 'DEMO Casual Leave';
  if not exists (select 1 from public.leave_applications where applicant_id = v_admin and leave_type_id = v_leave_type and start_date = current_date + 20) then
    insert into public.leave_applications(applicant_id, leave_type_id, start_date, end_date, reason)
    values (v_admin, v_leave_type, current_date + 20, current_date + 21, 'Demo pending leave request');
  end if;
  insert into public.salary_structures(employee_id, base_salary, allowance_amount, deduction_amount, effective_from, active)
  select v_teacher, 28000, 2000, 500, date '2026-04-01', true
  where not exists (select 1 from public.salary_structures where employee_id = v_teacher and effective_from = date '2026-04-01');
  if not exists (select 1 from public.salary_components where employee_id = v_teacher and component_name = 'DEMO Travel allowance' and effective_from = date '2026-04-01') then
    insert into public.salary_components(employee_id, component_name, component_type, amount, effective_from)
    values (v_teacher, 'DEMO Travel allowance', 'allowance', 1000, date '2026-04-01');
  end if;
  if not exists (select 1 from public.salary_components where employee_id = v_teacher and component_name = 'DEMO Insurance deduction' and effective_from = date '2026-04-01') then
    insert into public.salary_components(employee_id, component_name, component_type, amount, effective_from)
    values (v_teacher, 'DEMO Insurance deduction', 'deduction', 500, date '2026-04-01');
  end if;
  v_period_start := date_trunc('month', current_date - interval '1 month')::date;
  v_period_end := (date_trunc('month', current_date)::date - 1);
  insert into public.payroll_runs(period_start, period_end, status, approved_by)
  values (v_period_start, v_period_end, 'approved', v_admin)
  on conflict (period_start, period_end) do nothing;
  select id into v_payroll_run from public.payroll_runs where period_start = v_period_start and period_end = v_period_end;
  insert into public.payslips(payroll_run_id, employee_id, gross_amount, allowance_amount, deductions, net_amount, payment_status)
  values (v_payroll_run, v_teacher, 31000, 3000, 1000, 30000, 'unpaid')
  on conflict (payroll_run_id, employee_id) do update
    set gross_amount = excluded.gross_amount, allowance_amount = excluded.allowance_amount,
        deductions = excluded.deductions, net_amount = excluded.net_amount;

  if not exists (select 1 from public.announcements where title = 'DEMO Welcome to Term 1') then
    insert into public.announcements(title, body, published, publish_at, created_by, target_roles)
    values ('DEMO Welcome to Term 1', 'Welcome back. Please review the timetable and upcoming assessment dates.', true, now(), v_admin, '{}');
  end if;
  if not exists (select 1 from public.notifications where user_id = v_admin and title = 'DEMO Sample notification') then
    insert into public.notifications(user_id, title, body, type)
    values (v_admin, 'DEMO Sample notification', 'Your demonstration dashboard is ready to explore.', 'general');
  end if;

  insert into public.accounts(name, account_type, opening_balance)
  select 'DEMO General Fund', 'bank', 250000
  where not exists (select 1 from public.accounts where name = 'DEMO General Fund');
  select id into v_account from public.accounts where name = 'DEMO General Fund' limit 1;
  if not exists (select 1 from public.financial_transactions where reference = 'DEMO-EXP-001') then
    insert into public.financial_transactions(account_id, transaction_type, amount, description, transaction_date, reference, created_by)
    values (v_account, 'expense', 8500, 'DEMO Classroom supplies', current_date - 3, 'DEMO-EXP-001', v_admin);
  end if;

  if not exists (select 1 from public.visitors where full_name = 'Demo Visitor' and phone = '+919900000003') then
    insert into public.visitors(full_name, phone, purpose, person_to_meet, recorded_by)
    values ('Demo Visitor', '+919900000003', 'Admission enquiry', 'Admissions Office', v_admin);
  end if;

  insert into public.inventory_categories(name) values ('DEMO Classroom supplies')
  on conflict (name) do nothing;
  select id into v_inventory_category from public.inventory_categories where name = 'DEMO Classroom supplies';
  insert into public.inventory_items(category_id, name, sku, quantity, reorder_level, unit)
  values (v_inventory_category, 'DEMO Exercise books', 'DEMO-STOCK-001', 80, 20, 'piece')
  on conflict (sku) do update set quantity = excluded.quantity, reorder_level = excluded.reorder_level;
  select id into v_inventory_item from public.inventory_items where sku = 'DEMO-STOCK-001';
  if not exists (select 1 from public.stock_transactions where item_id = v_inventory_item and remarks = 'DEMO opening stock') then
    insert into public.stock_transactions(item_id, transaction_type, quantity, remarks, performed_by)
    values (v_inventory_item, 'receive', 80, 'DEMO opening stock', v_admin);
  end if;
  insert into public.asset_records(asset_tag, name, category, purchase_date, purchase_value, status)
  values ('DEMO-ASSET-001', 'DEMO Projector', 'Classroom equipment', current_date - 100, 45000, 'available')
  on conflict (asset_tag) do update set status = excluded.status;

  select id into v_hostel from public.hostels where name = 'DEMO Student Residence' limit 1;
  if v_hostel is null then
    insert into public.hostels(name, address, active) values ('DEMO Student Residence', 'Demo Campus', true) returning id into v_hostel;
  end if;
  select id into v_hostel_room from public.hostel_rooms where hostel_id = v_hostel and room_number = 'DEMO-101' limit 1;
  if v_hostel_room is null then
    insert into public.hostel_rooms(hostel_id, room_number, capacity) values (v_hostel, 'DEMO-101', 2) returning id into v_hostel_room;
  end if;
  select id into v_hostel_bed from public.hostel_beds where room_id = v_hostel_room and bed_number = 'DEMO-A' limit 1;
  if v_hostel_bed is null then
    insert into public.hostel_beds(room_id, bed_number, occupied) values (v_hostel_room, 'DEMO-A', true) returning id into v_hostel_bed;
  end if;
  if not exists (select 1 from public.hostel_allocations where student_id = v_student_one and bed_id = v_hostel_bed and active) then
    insert into public.hostel_allocations(student_id, bed_id, allocated_at, active)
    values (v_student_one, v_hostel_bed, current_date - 30, true);
  end if;

  if not exists (select 1 from public.school_events where title = 'DEMO Science Exhibition') then
    insert into public.school_events(title, description, event_type, start_at, end_at, published)
    values ('DEMO Science Exhibition', 'Student science projects and demonstrations.', 'Academic event',
      (current_date + 14)::timestamptz, (current_date + 14)::timestamptz + interval '4 hours', true);
  end if;

  insert into public.document_templates(name, type, template, active)
  select 'DEMO Bonafide Certificate', 'bonafide',
    '{"school_name":"North Valley Academy","signature_label":"Principal"}'::jsonb, true
  where not exists (select 1 from public.document_templates where name = 'DEMO Bonafide Certificate');
  if not exists (select 1 from public.student_certificates where certificate_number = 'DEMO-CERT-001') then
    insert into public.student_certificates(student_id, certificate_number, certificate_type, issued_by, payload)
    values (v_student_one, 'DEMO-CERT-001', 'Bonafide', v_admin,
      jsonb_build_object('student_name', 'Ananya Borah', 'purpose', 'School records demonstration'));
  end if;
end;
$$;

commit;
