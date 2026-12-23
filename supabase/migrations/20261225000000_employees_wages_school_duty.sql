-- Employee wage rates, Aadhar details for EH staff, multi-work attendance items,
-- school duty petrol expenses, finance party links on advances, and decoupled vehicles.
begin;

alter table public.employees
  add column default_wage_paise bigint not null default 0 check (default_wage_paise >= 0),
  add column aadhar_number text not null default '' check (aadhar_number = '' or aadhar_number ~ '^[0-9]{12}$');

alter table public.attendance
  add column work_items jsonb not null default '[]'::jsonb check (jsonb_typeof(work_items) = 'array'),
  add column wage_paise bigint not null default 0 check (wage_paise >= 0),
  add column wage_paid_paise bigint not null default 0 check (wage_paid_paise >= 0 and wage_paid_paise <= wage_paise),
  add column school_duty boolean not null default false,
  add column petrol_expense_paise bigint not null default 0 check (petrol_expense_paise >= 0),
  add column petrol_paid_paise bigint not null default 0 check (petrol_paid_paise >= 0 and petrol_paid_paise <= petrol_expense_paise);

update public.attendance
  set work_items = coalesce(
    (select jsonb_agg(btrim(line)) from unnest(regexp_split_to_array(notes, E'\\r?\\n')) as line where btrim(line) <> ''),
    '[]'::jsonb
  )
  where btrim(coalesce(notes, '')) <> '' and work_items = '[]'::jsonb;

alter table public.cash_advances
  add column party_id text,
  add constraint cash_advances_party_fk foreign key (farm_id, party_id) references public.employees(farm_id, id);

alter table public.advance_expenses
  add column paid_to_id text,
  add constraint advance_expenses_paid_to_fk foreign key (farm_id, paid_to_id) references public.employees(farm_id, id);

-- Seed School duty task for existing farms.
insert into public.tasks(farm_id, id, name, description)
  select f.id, 'task-school-duty', 'School duty', 'School drop-off and pickup duty'
  from public.farms f
  where not exists (
    select 1 from public.tasks t where t.farm_id = f.id and (t.id = 'task-school-duty' or lower(t.name) = 'school duty')
  );

-- Update bootstrap to include School duty for newly created farms.
create or replace function public.koodu_bootstrap() returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); f uuid; begin
  if u is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 1));
  select farm_id into f from public.farm_members where user_id = u order by created_at, farm_id limit 1;
  if f is not null then return f; end if;
  insert into public.farms(owner_id) values(u) returning id into f;
  insert into public.farm_members(farm_id, user_id, role) values(f, u, 'owner');
  insert into public.tasks(farm_id, id, name, description) values
    (f, 'task-farming', 'Farming', ''),
    (f, 'task-welding', 'Welding', ''),
    (f, 'task-plumbing', 'Plumbing', ''),
    (f, 'task-masonry', 'Masonry', ''),
    (f, 'task-school-duty', 'School duty', 'School drop-off and pickup duty');
  insert into public.payment_modes(farm_id, id, name) values (f, 'pay-cash', 'Cash'), (f, 'pay-gpay', 'GPay');
  insert into public.expense_categories(farm_id, id, name) values
    (f, 'expense-fuel', 'Fuel'), (f, 'expense-food', 'Driver Food'), (f, 'expense-tolls', 'Tolls'), (f, 'expense-rent', 'Rent'), (f, 'expense-other', 'Other');
  return f;
end $$;

-- Vehicles are not bound to a single driver; allow deactivating any employee without vehicle locks.
create or replace function koodu_private.assert_finances(f uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists(select 1 from public.sales s join public.financial_transactions t on (t.farm_id,t.sale_id)=(s.farm_id,s.id) where s.farm_id=f group by s.id,s.total_paise,s.date having sum(t.amount_paise)>s.total_paise or min(t.date)<s.date) then
    raise exception 'Collections cannot exceed the sale total or predate the sale.' using errcode='23514';
  end if;
  if exists(select 1 from public.purchases p join public.financial_transactions t on (t.farm_id,t.purchase_id)=(p.farm_id,p.id) where p.farm_id=f group by p.id,p.amount_paise,p.date having sum(t.amount_paise)>p.amount_paise or min(t.date)<p.date) then
    raise exception 'Payments cannot exceed the purchase amount or predate the entry.' using errcode='23514';
  end if;
  if exists(select 1 from public.financial_transactions t where t.farm_id=f and t.source='salary' group by t.driver_id having sum(t.amount_paise) > coalesce((select sum(salary_paise) from public.trips tr where tr.farm_id=f and tr.driver_id=t.driver_id),0)) then
    raise exception 'Salary payments cannot exceed the driver’s agreed trip pay.' using errcode='23514';
  end if;
end $$;

alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_trip_roles;
alter function public.mutate_trip_roles(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_trip_roles(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb;
  record_id text := nullif(d->>'id','');
  v_name text; v_tags text; v_details text; v_active boolean;
  v_default_wage bigint; v_aadhar text;
  v_employee text; v_task text; v_date date; v_notes text; v_items jsonb;
  v_wage bigint; v_wage_paid bigint; v_school boolean; v_petrol bigint; v_petrol_paid bigint;
  v_direction text; v_party_id text; v_party_name text; v_purpose text; v_amount bigint; v_mode text;
  v_advance_id text; v_desc text; v_paid_to_id text; v_paid_to text; v_category text;
  v_links bigint; v_spent bigint;
begin
  if p_action not in ('saveEmployee','saveAttendance','saveCashAdvance','saveAdvanceExpense') then
    return koodu_private.mutate_trip_roles(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;
  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then
    raise exception 'You do not have permission to change these records.' using errcode='42501';
  end if;
  if p_action='saveEmployee' and membership not in ('owner','admin') then
    raise exception 'Only farm administrators can change reference records.' using errcode='42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_farm_id::text,0));
  select * into receipt from public.operation_receipts where farm_id=p_farm_id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from u or receipt.action<>p_action or receipt.payload<>d then
      raise exception 'This request identifier has already been used.' using errcode='22023';
    end if;
    return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',receipt.result,'replayed',true);
  end if;
  select f.revision into revision from public.farms f where f.id=p_farm_id for update;
  if revision is distinct from p_expected_revision then
    raise exception 'Records changed on another device. Close this form and refresh your data.' using errcode='40001';
  end if;

  case p_action
  when 'saveEmployee' then
    if record_id is not null then
      select to_jsonb(e) into previous from public.employees e where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This employee is no longer available.' using errcode='P0002'; end if;
    end if;
    v_name := koodu_private.clean(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter an employee name within 80 characters.' using errcode='23514'; end if;
    v_tags := upper(btrim(coalesce(d->>'tags', previous->>'tags', 'E')));
    if v_tags = '' then v_tags := 'E'; end if;
    if v_tags !~ '^[A-Z]{1,6}$' then raise exception 'Use 1–6 uppercase tag letters.' using errcode='22023'; end if;
    v_details := btrim(coalesce(d->>'details', previous->>'details', ''));
    if length(v_details) > 500 then raise exception 'Keep details within 500 characters.' using errcode='23514'; end if;
    v_active := coalesce(nullif(d->>'active','')::boolean, (previous->>'active')::boolean, true);
    if d ? 'defaultWagePaise' and nullif(d->>'defaultWagePaise','') is not null then
      v_default_wage := (d->>'defaultWagePaise')::bigint;
      if v_default_wage < 0 then raise exception 'Enter a non-negative wage amount.' using errcode='23514'; end if;
    elsif d ? 'defaultWage' and nullif(d->>'defaultWage','') is not null then
      v_default_wage := koodu_private.hundredths(d->>'defaultWage');
    else
      v_default_wage := coalesce((previous->>'default_wage_paise')::bigint, 0);
    end if;
    if d ? 'aadharNumber' then
      v_aadhar := regexp_replace(coalesce(d->>'aadharNumber',''), '[\s-]', '', 'g');
      if v_aadhar <> '' and v_aadhar !~ '^[0-9]{12}$' then
        raise exception 'Enter a valid 12-digit Aadhar number, or leave blank.' using errcode='23514';
      end if;
    else
      v_aadhar := coalesce(previous->>'aadhar_number', '');
    end if;
    if record_id is null then
      insert into public.employees(farm_id,code,name,tags,details,default_wage_paise,aadhar_number,active)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'employee','EMP',3),v_name,v_tags,v_details,v_default_wage,v_aadhar,v_active)
        returning to_jsonb(employees) into saved;
    else
      update public.employees set name=v_name,tags=v_tags,details=v_details,default_wage_paise=v_default_wage,aadhar_number=v_aadhar,active=v_active
        where farm_id=p_farm_id and id=record_id returning to_jsonb(employees) into saved;
    end if;

  when 'saveAttendance' then
    if record_id is not null then
      select to_jsonb(a) into previous from public.attendance a where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This check-in is no longer available.' using errcode='P0002'; end if;
      if (d ? 'employeeId' and d->>'employeeId' is distinct from previous->>'employee_id')
        or (d ? 'date' and d->>'date' is distinct from previous->>'date') then
        raise exception 'The employee and date cannot be changed. Remove this check-in and add the correct one.' using errcode='23514';
      end if;
      v_employee := previous->>'employee_id';
      v_date := (previous->>'date')::date;
    else
      v_employee := nullif(d->>'employeeId','');
      v_date := (d->>'date')::date;
      if v_employee is null or not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_employee and active and tags like '%E%') then
        raise exception 'Choose an active attendance employee.' using errcode='23514';
      end if;
    end if;
    v_task := nullif(d->>'taskId','');
    if v_task is null then raise exception 'Choose a primary task type.' using errcode='23514'; end if;
    if record_id is null or v_task is distinct from previous->>'task_id' then
      perform koodu_private.require_active(p_farm_id,'tasks',v_task);
    end if;
    if d ? 'workItems' and jsonb_typeof(d->'workItems') = 'array' then
      select coalesce(jsonb_agg(btrim(val)), '[]'::jsonb) into v_items
        from jsonb_array_elements_text(d->'workItems') as val
        where btrim(val) <> '';
      select coalesce(string_agg(val, E'\n'), '') into v_notes
        from jsonb_array_elements_text(v_items) as val;
    else
      v_notes := btrim(coalesce(d->>'notes', ''));
      select coalesce(jsonb_agg(btrim(line)), '[]'::jsonb) into v_items
        from unnest(regexp_split_to_array(v_notes, E'\\r?\\n')) as line
        where btrim(line) <> '';
    end if;
    if length(v_notes) > 500 then raise exception 'Keep accomplishment notes within 500 characters.' using errcode='23514'; end if;
    v_wage := case
      when d ? 'wage' and nullif(d->>'wage','') is not null then koodu_private.hundredths(d->>'wage')
      when d ? 'wage' then 0
      when d ? 'wagePaise' and nullif(d->>'wagePaise','') is not null then (d->>'wagePaise')::bigint
      else coalesce((previous->>'wage_paise')::bigint, 0)
    end;
    v_wage_paid := case
      when d ? 'wagePaid' and nullif(d->>'wagePaid','') is not null then koodu_private.hundredths(d->>'wagePaid')
      when d ? 'wagePaid' then 0
      when d ? 'wagePaidPaise' and nullif(d->>'wagePaidPaise','') is not null then (d->>'wagePaidPaise')::bigint
      else coalesce((previous->>'wage_paid_paise')::bigint, 0)
    end;
    if v_wage < 0 or v_wage_paid < 0 or v_wage_paid > v_wage then
      raise exception 'Paid wage cannot exceed the day’s wage.' using errcode='23514';
    end if;
    v_school := coalesce((d->>'schoolDuty')::boolean, (previous->>'school_duty')::boolean, false);
    if v_school then
      v_petrol := case
        when d ? 'petrolExpense' and nullif(d->>'petrolExpense','') is not null then koodu_private.hundredths(d->>'petrolExpense')
        when d ? 'petrolExpense' then 0
        when d ? 'petrolExpensePaise' and nullif(d->>'petrolExpensePaise','') is not null then (d->>'petrolExpensePaise')::bigint
        else coalesce((previous->>'petrol_expense_paise')::bigint, 0)
      end;
      v_petrol_paid := case
        when d ? 'petrolPaid' and nullif(d->>'petrolPaid','') is not null then koodu_private.hundredths(d->>'petrolPaid')
        when d ? 'petrolPaid' then 0
        when d ? 'petrolPaidPaise' and nullif(d->>'petrolPaidPaise','') is not null then (d->>'petrolPaidPaise')::bigint
        else coalesce((previous->>'petrol_paid_paise')::bigint, 0)
      end;
    else
      v_petrol := 0;
      v_petrol_paid := 0;
    end if;
    if v_petrol < 0 or v_petrol_paid < 0 or v_petrol_paid > v_petrol then
      raise exception 'Paid petrol cannot exceed the petrol expense.' using errcode='23514';
    end if;
    if record_id is null then
      insert into public.attendance(farm_id,date,employee_id,task_id,notes,work_items,wage_paise,wage_paid_paise,school_duty,petrol_expense_paise,petrol_paid_paise)
        values(p_farm_id,v_date,v_employee,v_task,v_notes,v_items,v_wage,v_wage_paid,v_school,v_petrol,v_petrol_paid)
        returning to_jsonb(attendance) into saved;
    else
      update public.attendance set task_id=v_task,notes=v_notes,work_items=v_items,wage_paise=v_wage,wage_paid_paise=v_wage_paid,school_duty=v_school,petrol_expense_paise=v_petrol,petrol_paid_paise=v_petrol_paid
        where farm_id=p_farm_id and id=record_id returning to_jsonb(attendance) into saved;
    end if;

  when 'saveCashAdvance' then
    if record_id is not null then
      select to_jsonb(a) into previous from public.cash_advances a where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This advance is no longer available.' using errcode='P0002'; end if;
    end if;
    v_direction := d->>'direction';
    if v_direction is null or v_direction not in ('in','out') then raise exception 'Choose advance given or received.' using errcode='22023'; end if;
    v_party_id := nullif(d->>'partyId','');
    if v_party_id is not null and not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_party_id) then
      raise exception 'Choose a valid person.' using errcode='23514';
    end if;
    v_party_name := btrim(coalesce(d->>'partyName',''));
    if v_party_name = '' and v_party_id is not null then
      select name into v_party_name from public.employees where farm_id=p_farm_id and id=v_party_id;
    end if;
    if length(v_party_name) not between 1 and 80 then raise exception 'Enter who gave or received the advance.' using errcode='23514'; end if;
    v_purpose := btrim(coalesce(d->>'purpose',''));
    if length(v_purpose) not between 1 and 120 then raise exception 'Enter a short purpose.' using errcode='23514'; end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if record_id is null or v_mode is distinct from previous->>'payment_mode_id' then
      perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
    end if;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep notes within 500 characters.' using errcode='23514'; end if;
    if record_id is not null then
      select coalesce(sum(amount_paise),0) into v_links from public.advance_matches where farm_id=p_farm_id and advance_id=record_id;
      select coalesce(sum(amount_paise),0) into v_spent from public.advance_expenses where farm_id=p_farm_id and advance_id=record_id;
      if (v_links > 0 or v_spent > 0) and v_direction <> 'out' then
        raise exception 'Remove recorded spending before changing this to money received.' using errcode='23514';
      end if;
      if v_amount < v_links + v_spent then
        raise exception 'Amount cannot fall below recorded spending and matches.' using errcode='23514';
      end if;
      if exists(select 1 from public.advance_expenses where farm_id=p_farm_id and advance_id=record_id and date < v_date) then
        raise exception 'The advance date cannot be after its recorded spending.' using errcode='23514';
      end if;
      update public.cash_advances set date=v_date,direction=v_direction,party_id=v_party_id,party_name=v_party_name,purpose=v_purpose,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
        where farm_id=p_farm_id and id=record_id returning to_jsonb(cash_advances) into saved;
    else
      insert into public.cash_advances(farm_id,code,date,direction,party_id,party_name,purpose,amount_paise,payment_mode_id,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'advance','ADV'),v_date,v_direction,v_party_id,v_party_name,v_purpose,v_amount,v_mode,v_notes)
        returning to_jsonb(cash_advances) into saved;
    end if;

  when 'saveAdvanceExpense' then
    v_advance_id := nullif(d->>'advanceId','');
    if not exists(select 1 from public.cash_advances where farm_id=p_farm_id and id=v_advance_id and direction='out') then
      raise exception 'Choose an advance that was given out.' using errcode='23514';
    end if;
    if record_id is not null then
      select to_jsonb(e) into previous from public.advance_expenses e where farm_id=p_farm_id and id=record_id and advance_id=v_advance_id;
      if previous is null then raise exception 'This expense is no longer available.' using errcode='P0002'; end if;
    end if;
    v_date := (d->>'date')::date;
    if v_date < (select date from public.cash_advances where farm_id=p_farm_id and id=v_advance_id) then
      raise exception 'Choose an expense date on or after the advance.' using errcode='23514';
    end if;
    v_desc := btrim(coalesce(d->>'description',''));
    if length(v_desc) not between 1 and 120 then raise exception 'Describe the expense within 120 characters.' using errcode='23514'; end if;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    select coalesce(sum(amount_paise),0) into v_links from public.advance_matches where farm_id=p_farm_id and advance_id=v_advance_id;
    select coalesce(sum(amount_paise),0) into v_spent from public.advance_expenses where farm_id=p_farm_id and advance_id=v_advance_id and id is distinct from record_id;
    if v_amount + v_links + v_spent > (select amount_paise from public.cash_advances where farm_id=p_farm_id and id=v_advance_id) then
      raise exception 'This exceeds the remaining advance balance.' using errcode='23514';
    end if;
    v_paid_to_id := nullif(d->>'paidToId','');
    if v_paid_to_id is not null and not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_paid_to_id) then
      raise exception 'Choose a valid payee.' using errcode='23514';
    end if;
    v_paid_to := btrim(coalesce(d->>'paidTo',''));
    if v_paid_to = '' and v_paid_to_id is not null then
      select name into v_paid_to from public.employees where farm_id=p_farm_id and id=v_paid_to_id;
    end if;
    if length(v_paid_to) > 80 then raise exception 'Keep the payee within 80 characters.' using errcode='23514'; end if;
    v_category := nullif(d->>'categoryId','');
    if v_category is not null and (record_id is null or v_category is distinct from previous->>'category_id') then
      perform koodu_private.require_active(p_farm_id,'expense_categories',v_category);
    end if;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep notes within 500 characters.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.advance_expenses(farm_id,advance_id,date,description,paid_to_id,paid_to,category_id,amount_paise,notes)
        values(p_farm_id,v_advance_id,v_date,v_desc,v_paid_to_id,v_paid_to,v_category,v_amount,v_notes)
        returning to_jsonb(advance_expenses) into saved;
    else
      update public.advance_expenses set date=v_date,description=v_desc,paid_to_id=v_paid_to_id,paid_to=v_paid_to,category_id=v_category,amount_paise=v_amount,notes=v_notes
        where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_expenses) into saved;
    end if;
  end case;

  if saved is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
  perform koodu_private.assert_finances(p_farm_id);
  update public.farms f set revision=f.revision+1 where f.id=p_farm_id;
  insert into public.operation_receipts(farm_id,request_id,actor_id,action,payload,result)
    values(p_farm_id,p_request_id,u,p_action,d,jsonb_build_object('ok',true,'record',saved));
  return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',jsonb_build_object('ok',true,'record',saved),'replayed',false);
end $$;

revoke all on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) to authenticated;
commit;
