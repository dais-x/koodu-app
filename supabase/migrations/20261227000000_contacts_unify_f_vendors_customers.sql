-- Separate F. contacts from employees and unify vendors, customers and finance contacts
-- into a single public.contacts table in 3NF with exclusive-arc foreign keys.
begin;

-- Immutable helpers to normalize contact names (strip optional "F." prefix and collapse spaces).
create or replace function koodu_private.strip_f_prefix(value text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(btrim(coalesce(value, '')), '^f\.\s*', '', 'i'), '\s+', ' ', 'g');
$$;

create or replace function koodu_private.party_key(value text) returns text
language sql immutable set search_path = '' as $$
  select lower(koodu_private.strip_f_prefix(value));
$$;

-- 1. Create unified F. contacts table (replaces public.vendors, public.customers, and F-tagged employees).
create table public.contacts (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  details text not null default '' check (length(details) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (farm_id, id),
  unique (farm_id, code)
);

create unique index contacts_name_unique on public.contacts (farm_id, koodu_private.party_key(name));
alter table public.contacts enable row level security;
create policy member_read on public.contacts for select to authenticated using (koodu_private.is_member(farm_id));
revoke all on public.contacts from public, anon, authenticated;
grant select on public.contacts to authenticated;

-- 2. Migrate F-tagged employees, vendors and customers into public.contacts (deduplicated per farm by name).
create temp table _koodu_emp_to_contact (
  farm_id uuid not null,
  emp_id text not null,
  contact_id text not null,
  primary key (farm_id, emp_id)
) on commit drop;

create temp table _koodu_vendor_to_contact (
  farm_id uuid not null,
  vendor_id text not null,
  contact_id text not null,
  primary key (farm_id, vendor_id)
) on commit drop;

create temp table _koodu_customer_to_contact (
  farm_id uuid not null,
  customer_id text not null,
  contact_id text not null,
  primary key (farm_id, customer_id)
) on commit drop;

do $$
declare r record; target_id text; clean_name text; clean_key text;
begin
  -- First copy F-tagged employees (preserving IDs where possible).
  for r in select * from public.employees where upper(tags) like 'F%' order by farm_id, created_at, id loop
    clean_name := koodu_private.strip_f_prefix(r.name);
    if clean_name = '' then clean_name := koodu_private.clean(r.name); end if;
    clean_key := koodu_private.party_key(clean_name);
    select c.id into target_id from public.contacts c where c.farm_id = r.farm_id and koodu_private.party_key(c.name) = clean_key limit 1;
    if target_id is null then
      target_id := r.id;
      insert into public.contacts (farm_id, id, code, name, details, active, created_at)
        values (r.farm_id, target_id, koodu_private.next_code(r.farm_id, 'contact', 'F', 3), clean_name, btrim(coalesce(r.details, '')), r.active, coalesce(r.created_at, now()));
    elsif btrim(coalesce(r.details, '')) <> '' then
      update public.contacts set details = btrim(r.details) where farm_id = r.farm_id and id = target_id and details = '';
    end if;
    insert into _koodu_emp_to_contact (farm_id, emp_id, contact_id) values (r.farm_id, r.id, target_id);
  end loop;

  -- Then merge vendors into public.contacts.
  for r in select * from public.vendors order by farm_id, created_at, id loop
    clean_name := koodu_private.strip_f_prefix(r.name);
    if clean_name = '' then clean_name := koodu_private.clean(r.name); end if;
    clean_key := koodu_private.party_key(clean_name);
    select c.id into target_id from public.contacts c where c.farm_id = r.farm_id and koodu_private.party_key(c.name) = clean_key limit 1;
    if target_id is null then
      target_id := r.id;
      if exists (select 1 from public.contacts c where c.farm_id = r.farm_id and c.id = target_id) then
        target_id := gen_random_uuid()::text;
      end if;
      insert into public.contacts (farm_id, id, code, name, details, active, created_at)
        values (r.farm_id, target_id, koodu_private.next_code(r.farm_id, 'contact', 'F', 3), clean_name, btrim(coalesce(r.contact, '')), true, coalesce(r.created_at, now()));
    elsif btrim(coalesce(r.contact, '')) <> '' then
      update public.contacts set details = btrim(r.contact) where farm_id = r.farm_id and id = target_id and details = '';
    end if;
    insert into _koodu_vendor_to_contact (farm_id, vendor_id, contact_id) values (r.farm_id, r.id, target_id);
  end loop;

  -- Then merge customers into public.contacts.
  for r in select * from public.customers order by farm_id, created_at, id loop
    clean_name := koodu_private.strip_f_prefix(r.name);
    if clean_name = '' then clean_name := koodu_private.clean(r.name); end if;
    clean_key := koodu_private.party_key(clean_name);
    select c.id into target_id from public.contacts c where c.farm_id = r.farm_id and koodu_private.party_key(c.name) = clean_key limit 1;
    if target_id is null then
      target_id := r.id;
      if exists (select 1 from public.contacts c where c.farm_id = r.farm_id and c.id = target_id) then
        target_id := gen_random_uuid()::text;
      end if;
      insert into public.contacts (farm_id, id, code, name, details, active, created_at)
        values (r.farm_id, target_id, koodu_private.next_code(r.farm_id, 'contact', 'F', 3), clean_name, btrim(coalesce(r.contact, '')), true, coalesce(r.created_at, now()));
    elsif btrim(coalesce(r.contact, '')) <> '' then
      update public.contacts set details = btrim(r.contact) where farm_id = r.farm_id and id = target_id and details = '';
    end if;
    insert into _koodu_customer_to_contact (farm_id, customer_id, contact_id) values (r.farm_id, r.id, target_id);
  end loop;
end $$;

-- 3. Repoint sales, purchases, manual transactions, cash advances and advance expenses to public.contacts.
alter table public.sales add column contact_id text;
update public.sales s
  set contact_id = m.contact_id
  from _koodu_customer_to_contact m
  where m.farm_id = s.farm_id and m.customer_id = s.customer_id;
alter table public.sales alter column contact_id set not null;

alter table public.purchases add column contact_id text;
update public.purchases p
  set contact_id = m.contact_id
  from _koodu_vendor_to_contact m
  where m.farm_id = p.farm_id and m.vendor_id = p.vendor_id;
alter table public.purchases alter column contact_id set not null;

alter table public.financial_transactions add column contact_id text;
update public.financial_transactions t
  set contact_id = m.contact_id, party_id = null
  from _koodu_emp_to_contact m
  where m.farm_id = t.farm_id and m.emp_id = t.party_id;

alter table public.cash_advances add column contact_id text;
update public.cash_advances a
  set contact_id = m.contact_id, party_id = null
  from _koodu_emp_to_contact m
  where m.farm_id = a.farm_id and m.emp_id = a.party_id;

alter table public.advance_expenses add column paid_to_contact_id text;
update public.advance_expenses e
  set paid_to_contact_id = m.contact_id, paid_to_id = null
  from _koodu_emp_to_contact m
  where m.farm_id = e.farm_id and m.emp_id = e.paid_to_id;

-- Remove F-tagged employees that have no worker/trip references; convert any rare edge case to E to protect history.
delete from public.employees e
  using _koodu_emp_to_contact m
  where e.farm_id = m.farm_id and e.id = m.emp_id
    and not exists (select 1 from public.attendance a where a.farm_id = e.farm_id and a.employee_id = e.id)
    and not exists (select 1 from public.vehicles v where v.farm_id = e.farm_id and v.driver_id = e.id)
    and not exists (select 1 from public.trips tr where tr.farm_id = e.farm_id and (tr.driver_id = e.id or tr.co_driver_id = e.id or tr.loader_id = e.id))
    and not exists (select 1 from public.financial_transactions ft where ft.farm_id = e.farm_id and ft.driver_id = e.id);

update public.employees set tags = 'E' where upper(tags) like 'F%';

-- Enforce that employees never hold F. contacts going forward.
alter table public.employees
  add constraint employees_not_finance_check check (tags !~ '^F');

-- 4. Drop obsolete columns, foreign keys, indexes and tables (vendors, customers).
drop index if exists public.sales_customer_idx;
drop index if exists public.purchases_vendor_idx;

do $$
declare fk record;
begin
  for fk in
    select conrelid::regclass as table_name, conname
    from pg_constraint
    where contype = 'f' and confrelid in ('public.customers'::regclass, 'public.vendors'::regclass)
  loop
    execute format('alter table %s drop constraint %I', fk.table_name, fk.conname);
  end loop;
end $$;

alter table public.sales drop column customer_id;
alter table public.purchases drop column vendor_id;
drop table public.customers;
drop table public.vendors;

-- Add clean foreign keys, exclusive-arc checks, and supporting indexes.
alter table public.sales
  add constraint sales_contact_fk foreign key (farm_id, contact_id) references public.contacts(farm_id, id);
alter table public.purchases
  add constraint purchases_contact_fk foreign key (farm_id, contact_id) references public.contacts(farm_id, id);
alter table public.financial_transactions
  add constraint financial_transactions_contact_fk foreign key (farm_id, contact_id) references public.contacts(farm_id, id);
alter table public.cash_advances
  add constraint cash_advances_contact_fk foreign key (farm_id, contact_id) references public.contacts(farm_id, id),
  add constraint cash_advances_single_party_check check (not (party_id is not null and contact_id is not null));
alter table public.advance_expenses
  add constraint advance_expenses_paid_to_contact_fk foreign key (farm_id, paid_to_contact_id) references public.contacts(farm_id, id),
  add constraint advance_expenses_single_payee_check check (not (paid_to_id is not null and paid_to_contact_id is not null));

alter table public.financial_transactions drop constraint if exists financial_transactions_source_shape_check;
alter table public.financial_transactions
  add constraint financial_transactions_source_shape_check
  check (
    (source = 'manual' and direction in ('in','out')
      and ((party_id is not null)::int + (contact_id is not null)::int) = 1
      and sale_id is null and purchase_id is null and trip_id is null and driver_id is null
      and expense_kind is null and payment_mode_id is not null
      and length(btrim(notes)) between 1 and 250)
    or (source = 'sales' and direction is null and party_id is null and contact_id is null and sale_id is not null and purchase_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source = 'purchases' and direction is null and party_id is null and contact_id is null and purchase_id is not null and sale_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source = 'salary' and direction is null and party_id is null and contact_id is null and driver_id is not null and sale_id is null and purchase_id is null and trip_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source = 'fleet' and direction is null and party_id is null and contact_id is null and trip_id is not null and sale_id is null and purchase_id is null and driver_id is null and expense_kind is not null and category_id is not null and payment_mode_id is null)
  );

create index sales_contact_idx on public.sales (farm_id, contact_id);
create index purchases_contact_idx on public.purchases (farm_id, contact_id);
create index transactions_contact_idx on public.financial_transactions (farm_id, contact_id);
create index cash_advances_contact_idx on public.cash_advances (farm_id, contact_id);
create index advance_expenses_paid_to_contact_idx on public.advance_expenses (farm_id, paid_to_contact_id);

-- 5. Update reference validation and workspace snapshot.
create or replace function koodu_private.require_active(f uuid, table_name text, record_id text)
returns void language plpgsql set search_path = '' as $$
declare present boolean; begin
  if table_name not in ('tasks','payment_modes','expense_categories','vehicles','employees','contacts') then
    raise exception 'Invalid reference type.';
  end if;
  execute format('select exists(select 1 from public.%I where farm_id=$1 and id=$2 and active)', table_name)
    into present using f, record_id;
  if not present then
    raise exception 'Choose an active % record.', replace(table_name, '_', ' ') using errcode = '23514';
  end if;
end $$;

create or replace function public.koodu_snapshot(p_farm_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare output jsonb; rows jsonb; t text; begin
  if not koodu_private.is_member(p_farm_id) then raise exception 'You do not have access to this farm.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(p_farm_id::text,0));
  select jsonb_build_object('farm',to_jsonb(f),'role',(select role from public.farm_members where farm_id=p_farm_id and user_id=auth.uid())) into output from public.farms f where f.id=p_farm_id;
  foreach t in array array['tasks','payment_modes','expense_categories','vehicles','employees','contacts','attendance','sales','trips','purchases','financial_transactions','cash_advances','advance_matches','advance_expenses'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by created_at,id),''[]''::jsonb) from public.%I r where farm_id=$1',t) into rows using p_farm_id;
    output := output||jsonb_build_object(t,rows);
  end loop;
  return output;
end $$;

-- 6. Wrap mutation dispatcher for contacts, sales, purchases, employees, manual transactions and advances.
alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_safe_delete;
alter function public.mutate_safe_delete(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_safe_delete(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb;
  record_id text := nullif(d->>'id','');
  v_name text; v_tags text; v_details text; v_active boolean; v_used boolean := false;
  v_default_wage bigint; v_aadhar text;
  v_contact_id text; v_contact_name text; v_contact_details text;
  v_date date; v_notes text; v_kind text; v_item text; v_cat text; v_recurring boolean; v_ref text;
  v_pig_count_text text; v_pig_count integer; v_weights_json jsonb := '[]'::jsonb; v_elem jsonb;
  v_elem_hundredths bigint; v_weight_hundredths bigint := 0; v_discount_hundredths bigint := 0; v_rate bigint;
  v_amount bigint; v_initial bigint; v_mode text; v_direction text;
  v_party_id text; v_party_name text; v_purpose text;
  v_advance_id text; v_desc text; v_paid_to_id text; v_paid_to_contact_id text; v_paid_to text;
  v_links bigint; v_spent bigint; v_used_direct bigint; v_used_links bigint; v_available bigint; v_adv_amount bigint;
  v_advance public.cash_advances; v_payment public.financial_transactions;
begin
  if p_action in ('saveCustomer','saveVendor') then
    raise exception 'Vendors and customers are now F. Contacts. Please refresh the app.' using errcode='22023';
  end if;
  if p_action not in ('saveContact','removeContact','saveEmployee','saveSale','savePurchase','saveManualTransaction','saveCashAdvance','saveAdvanceExpense') then
    return koodu_private.mutate_safe_delete(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;
  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then
    raise exception 'You do not have permission to change these records.' using errcode='42501';
  end if;
  if p_action in ('saveEmployee','removeContact') and membership not in ('owner','admin') then
    raise exception 'Only farm administrators can change reference records.' using errcode='42501';
  end if;
  if p_action = 'saveContact' and membership not in ('owner','admin') then
    raise exception 'Only farm administrators can change F. contacts.' using errcode='42501';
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
  when 'saveContact' then
    if record_id is not null then
      select to_jsonb(c) into previous from public.contacts c where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This F. contact is no longer available.' using errcode='P0002'; end if;
    end if;
    v_name := koodu_private.strip_f_prefix(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter a contact name within 80 characters.' using errcode='23514'; end if;
    v_details := btrim(coalesce(d->>'details', previous->>'details', ''));
    if length(v_details) > 500 then raise exception 'Keep details within 500 characters.' using errcode='23514'; end if;
    v_active := coalesce(nullif(d->>'active','')::boolean, (previous->>'active')::boolean, true);
    if record_id is null then
      insert into public.contacts(farm_id,code,name,details,active)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'contact','F',3),v_name,v_details,v_active)
        returning to_jsonb(contacts) into saved;
    else
      update public.contacts set name=v_name,details=v_details,active=v_active
        where farm_id=p_farm_id and id=record_id returning to_jsonb(contacts) into saved;
    end if;

  when 'removeContact' then
    if record_id is null then raise exception 'Choose an F. contact to remove.' using errcode='22023'; end if;
    if not exists(select 1 from public.contacts where farm_id=p_farm_id and id=record_id) then
      raise exception 'This F. contact is no longer available.' using errcode='P0002';
    end if;
    v_used := exists(select 1 from public.sales where farm_id=p_farm_id and contact_id=record_id)
      or exists(select 1 from public.purchases where farm_id=p_farm_id and contact_id=record_id)
      or exists(select 1 from public.financial_transactions where farm_id=p_farm_id and contact_id=record_id)
      or exists(select 1 from public.cash_advances where farm_id=p_farm_id and contact_id=record_id)
      or exists(select 1 from public.advance_expenses where farm_id=p_farm_id and paid_to_contact_id=record_id);
    if v_used then
      raise exception 'This contact is used in existing history. Deactivate it instead so past reports stay intact.' using errcode='23514';
    end if;
    delete from public.contacts where farm_id=p_farm_id and id=record_id returning to_jsonb(contacts) into saved;

  when 'saveEmployee' then
    if record_id is not null then
      select to_jsonb(e) into previous from public.employees e where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This employee is no longer available.' using errcode='P0002'; end if;
    end if;
    v_name := koodu_private.clean(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter an employee name within 80 characters.' using errcode='23514'; end if;
    v_tags := upper(btrim(coalesce(d->>'tags', previous->>'tags', 'E')));
    if v_tags = '' then v_tags := 'E'; end if;
    if v_tags like 'F%' then
      raise exception 'Use F. Contacts for vendors, customers and finance contacts.' using errcode='23514';
    end if;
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

  when 'saveSale' then
    if record_id is not null then
      select to_jsonb(s) into previous from public.sales s where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This sale is no longer available.' using errcode='P0002'; end if;
    end if;
    v_date := (d->>'date')::date;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep sale notes within 500 characters.' using errcode='23514'; end if;
    v_pig_count_text := btrim(coalesce(d->>'pigCount',''));
    if v_pig_count_text !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Enter the number of pigs as a whole number between 1 and 500.' using errcode='22023';
    end if;
    v_pig_count := v_pig_count_text::integer;
    if jsonb_typeof(d->'pigWeightsKg') is distinct from 'array' or jsonb_array_length(d->'pigWeightsKg') <> v_pig_count then
      raise exception 'Enter the weight for every pig.' using errcode='23514';
    end if;
    for v_elem in select * from jsonb_array_elements(d->'pigWeightsKg') loop
      if jsonb_typeof(v_elem) not in ('number','string') then
        raise exception 'Enter a valid weight above zero for every pig.' using errcode='22023';
      end if;
      v_elem_hundredths := koodu_private.hundredths(v_elem #>> '{}');
      if v_elem_hundredths <= 0 then raise exception 'Every pig weight must be above zero.' using errcode='23514'; end if;
      v_weight_hundredths := v_weight_hundredths + v_elem_hundredths;
      if v_weight_hundredths > 9007199254740991 then raise exception 'These values are too large to calculate reliably.' using errcode='23514'; end if;
      v_weights_json := v_weights_json || to_jsonb(v_elem_hundredths);
    end loop;
    v_discount_hundredths := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'discountKg','')),''),'0'));
    if v_discount_hundredths >= v_weight_hundredths then raise exception 'Discount kg must be less than the total weight.' using errcode='23514'; end if;
    v_rate := koodu_private.hundredths(d->>'pricePerKg');
    if v_rate <= 0 then raise exception 'Enter a price above zero.' using errcode='23514'; end if;
    if v_weight_hundredths::numeric * v_rate > 9007199254740991 then raise exception 'These values are too large to calculate reliably.' using errcode='23514'; end if;
    v_contact_id := nullif(d->>'contactId','');
    if v_contact_id = 'new' then
      v_contact_name := koodu_private.strip_f_prefix(d->>'contactName');
      if length(v_contact_name) not between 1 and 80 then raise exception 'Enter a contact name within 80 characters.' using errcode='23514'; end if;
      v_contact_details := btrim(coalesce(d->>'contactDetails',''));
      if length(v_contact_details) > 500 then raise exception 'Keep contact details within 500 characters.' using errcode='23514'; end if;
      insert into public.contacts(farm_id,code,name,details)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'contact','F',3),v_contact_name,v_contact_details)
        returning id into v_contact_id;
    elsif v_contact_id is null or not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_contact_id) then
      raise exception 'Choose an F. contact.' using errcode='23514';
    end if;
    if record_id is null then
      insert into public.sales(farm_id,code,date,contact_id,pig_count,pig_weights_hundredths,weight_hundredths,discount_weight_hundredths,rate_paise,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'sale','SAL'),v_date,v_contact_id,v_pig_count,v_weights_json,v_weight_hundredths,v_discount_hundredths,v_rate,v_notes)
        returning to_jsonb(sales) into saved;
      v_initial := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'amountReceived','')),''),'0'));
      if v_initial > 0 then
        perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
        insert into public.financial_transactions(farm_id,source,sale_id,date,amount_paise,payment_mode_id,notes)
          values(p_farm_id,'sales',saved->>'id',v_date,v_initial,d->>'paymentModeId','Initial collection recorded with sale.');
      end if;
    else
      update public.sales
        set date=v_date,contact_id=v_contact_id,pig_count=v_pig_count,pig_weights_hundredths=v_weights_json,
          weight_hundredths=v_weight_hundredths,discount_weight_hundredths=v_discount_hundredths,rate_paise=v_rate,notes=v_notes
        where farm_id=p_farm_id and id=record_id
        returning to_jsonb(sales) into saved;
    end if;

  when 'savePurchase' then
    v_advance_id := nullif(d->>'advanceId','');
    if v_advance_id is not null and record_id is not null then
      raise exception 'Choose advance funding when recording a new supplier payment.' using errcode='22023';
    end if;
    if record_id is not null then
      select to_jsonb(p) into previous from public.purchases p where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This purchase is no longer available.' using errcode='P0002'; end if;
    end if;
    v_date := (d->>'date')::date;
    v_kind := d->>'kind';
    v_item := btrim(coalesce(d->>'item',''));
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_contact_id := nullif(d->>'contactId','');
    if v_contact_id = 'new' then
      v_contact_name := koodu_private.strip_f_prefix(d->>'contactName');
      if length(v_contact_name) not between 1 and 80 then raise exception 'Enter a contact name within 80 characters.' using errcode='23514'; end if;
      v_contact_details := btrim(coalesce(d->>'contactDetails',''));
      if length(v_contact_details) > 500 then raise exception 'Keep contact details within 500 characters.' using errcode='23514'; end if;
      insert into public.contacts(farm_id,code,name,details)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'contact','F',3),v_contact_name,v_contact_details)
        returning id into v_contact_id;
    elsif v_contact_id is null or not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_contact_id) then
      raise exception 'Choose an F. contact.' using errcode='23514';
    end if;
    v_cat := case when v_kind='operating' then nullif(d->>'categoryId','') end;
    if v_kind='operating' and v_cat is distinct from previous->>'category_id' then
      perform koodu_private.require_active(p_farm_id,'expense_categories',v_cat);
    end if;
    v_recurring := coalesce((d->>'recurring')::boolean,false) and v_kind='operating';
    v_ref := btrim(coalesce(d->>'reference',''));
    v_notes := btrim(coalesce(d->>'notes',''));
    if record_id is null then
      insert into public.purchases(farm_id,code,date,kind,item,contact_id,category_id,amount_paise,recurring,reference,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'purchase','PUR'),v_date,v_kind,v_item,v_contact_id,v_cat,v_amount,v_recurring,v_ref,v_notes)
        returning to_jsonb(purchases) into saved;
      v_initial := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'amountPaid','')),''),'0'));
      if v_initial > 0 then
        perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
        insert into public.financial_transactions(farm_id,source,purchase_id,date,amount_paise,payment_mode_id,notes)
          values(p_farm_id,'purchases',saved->>'id',v_date,v_initial,d->>'paymentModeId','Initial payment recorded with entry.')
          returning * into v_payment;
      end if;
      if v_advance_id is not null then
        select * into v_advance from public.cash_advances where farm_id=p_farm_id and id=v_advance_id and direction='out';
        if not found then raise exception 'Choose an available advance.' using errcode='23514'; end if;
        if v_payment.id is null or v_payment.date < v_advance.date then
          raise exception 'Enter a supplier payment dated on or after this advance.' using errcode='23514';
        end if;
        select coalesce(sum(e.amount_paise),0) into v_used_direct from public.advance_expenses e where e.farm_id=p_farm_id and e.advance_id=v_advance_id;
        select coalesce(sum(x.applied_paise),0) into v_used_links from koodu_private.allocations(p_farm_id) x where x.advance_id=v_advance_id;
        v_available := v_advance.amount_paise - v_used_direct - v_used_links;
        v_adv_amount := case when nullif(d->>'advanceAmount','') is null then least(v_available, v_payment.amount_paise) else koodu_private.hundredths(d->>'advanceAmount') end;
        if v_adv_amount <= 0 or v_adv_amount > v_available or v_adv_amount > v_payment.amount_paise then
          raise exception 'The amount from this advance exceeds its balance or the payment amount.' using errcode='23514';
        end if;
        insert into public.advance_matches(farm_id,advance_id,transaction_id,transaction_ref,amount_paise)
          values(p_farm_id,v_advance_id,v_payment.id,'purchases:'||v_payment.id,v_adv_amount);
      end if;
    else
      update public.purchases
        set date=v_date,kind=v_kind,item=v_item,contact_id=v_contact_id,category_id=v_cat,amount_paise=v_amount,recurring=v_recurring,reference=v_ref,notes=v_notes
        where farm_id=p_farm_id and id=record_id
        returning to_jsonb(purchases) into saved;
    end if;

  when 'saveManualTransaction' then
    if record_id is not null then
      select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='manual';
      if previous is null then raise exception 'This transaction is no longer available.' using errcode='P0002'; end if;
    end if;
    v_direction := d->>'direction';
    if v_direction is null or v_direction not in ('in','out') then raise exception 'Choose credit or debit.' using errcode='22023'; end if;
    v_party_id := nullif(d->>'partyId','');
    v_contact_id := nullif(d->>'contactId','');
    if (v_party_id is not null and v_contact_id is not null) or (v_party_id is null and v_contact_id is null) then
      raise exception 'Choose either an employee or an F. contact.' using errcode='23514';
    end if;
    if v_party_id is not null and (record_id is null or v_party_id is distinct from previous->>'party_id') then
      if not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_party_id and active) then
        raise exception 'Choose an active employee.' using errcode='23514';
      end if;
    end if;
    if v_contact_id is not null and (record_id is null or v_contact_id is distinct from previous->>'contact_id') then
      if not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_contact_id and active) then
        raise exception 'Choose an active F. contact.' using errcode='23514';
      end if;
    end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if record_id is null or v_mode is distinct from previous->>'payment_mode_id' then
      perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
    end if;
    v_cat := nullif(d->>'categoryId','');
    if v_cat is not null and (record_id is null or v_cat is distinct from previous->>'category_id') then
      perform koodu_private.require_active(p_farm_id,'expense_categories',v_cat);
    end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_notes := btrim(coalesce(d->>'notes', previous->>'notes', ''));
    if length(v_notes) not between 1 and 250 then raise exception 'Enter transaction text within 250 characters.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.financial_transactions(farm_id,source,direction,party_id,contact_id,category_id,payment_mode_id,date,amount_paise,notes)
        values(p_farm_id,'manual',v_direction,v_party_id,v_contact_id,v_cat,v_mode,v_date,v_amount,v_notes)
        returning to_jsonb(financial_transactions) into saved;
    else
      update public.financial_transactions set direction=v_direction,party_id=v_party_id,contact_id=v_contact_id,category_id=v_cat,payment_mode_id=v_mode,date=v_date,amount_paise=v_amount,notes=v_notes
        where farm_id=p_farm_id and id=record_id and source='manual' returning to_jsonb(financial_transactions) into saved;
    end if;

  when 'saveCashAdvance' then
    if record_id is not null then
      select to_jsonb(a) into previous from public.cash_advances a where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This advance is no longer available.' using errcode='P0002'; end if;
    end if;
    v_direction := d->>'direction';
    if v_direction is null or v_direction not in ('in','out') then raise exception 'Choose advance given or received.' using errcode='22023'; end if;
    v_party_id := nullif(d->>'partyId','');
    v_contact_id := nullif(d->>'contactId','');
    if v_party_id is not null and v_contact_id is not null then
      raise exception 'Choose either an employee or an F. contact.' using errcode='23514';
    end if;
    if v_party_id is not null and not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_party_id) then
      raise exception 'Choose a valid employee.' using errcode='23514';
    end if;
    if v_contact_id is not null and not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_contact_id) then
      raise exception 'Choose a valid F. contact.' using errcode='23514';
    end if;
    v_party_name := btrim(coalesce(d->>'partyName',''));
    if v_party_name = '' and v_party_id is not null then
      select name into v_party_name from public.employees where farm_id=p_farm_id and id=v_party_id;
    elsif v_party_name = '' and v_contact_id is not null then
      select 'F.' || name into v_party_name from public.contacts where farm_id=p_farm_id and id=v_contact_id;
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
      update public.cash_advances set date=v_date,direction=v_direction,party_id=v_party_id,contact_id=v_contact_id,party_name=v_party_name,purpose=v_purpose,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
        where farm_id=p_farm_id and id=record_id returning to_jsonb(cash_advances) into saved;
    else
      insert into public.cash_advances(farm_id,code,date,direction,party_id,contact_id,party_name,purpose,amount_paise,payment_mode_id,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'advance','ADV'),v_date,v_direction,v_party_id,v_contact_id,v_party_name,v_purpose,v_amount,v_mode,v_notes)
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
    v_paid_to_contact_id := nullif(d->>'paidToContactId','');
    if v_paid_to_id is not null and v_paid_to_contact_id is not null then
      raise exception 'Choose either an employee or an F. contact.' using errcode='23514';
    end if;
    if v_paid_to_id is not null and not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_paid_to_id) then
      raise exception 'Choose a valid employee.' using errcode='23514';
    end if;
    if v_paid_to_contact_id is not null and not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_paid_to_contact_id) then
      raise exception 'Choose a valid F. contact.' using errcode='23514';
    end if;
    v_paid_to := btrim(coalesce(d->>'paidTo',''));
    if v_paid_to = '' and v_paid_to_id is not null then
      select name into v_paid_to from public.employees where farm_id=p_farm_id and id=v_paid_to_id;
    elsif v_paid_to = '' and v_paid_to_contact_id is not null then
      select 'F.' || name into v_paid_to from public.contacts where farm_id=p_farm_id and id=v_paid_to_contact_id;
    end if;
    if length(v_paid_to) > 80 then raise exception 'Keep the payee within 80 characters.' using errcode='23514'; end if;
    v_cat := nullif(d->>'categoryId','');
    if v_cat is not null and (record_id is null or v_cat is distinct from previous->>'category_id') then
      perform koodu_private.require_active(p_farm_id,'expense_categories',v_cat);
    end if;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep notes within 500 characters.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.advance_expenses(farm_id,advance_id,date,description,paid_to_id,paid_to_contact_id,paid_to,category_id,amount_paise,notes)
        values(p_farm_id,v_advance_id,v_date,v_desc,v_paid_to_id,v_paid_to_contact_id,v_paid_to,v_cat,v_amount,v_notes)
        returning to_jsonb(advance_expenses) into saved;
    else
      update public.advance_expenses set date=v_date,description=v_desc,paid_to_id=v_paid_to_id,paid_to_contact_id=v_paid_to_contact_id,paid_to=v_paid_to,category_id=v_cat,amount_paise=v_amount,notes=v_notes
        where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_expenses) into saved;
    end if;
  end case;

  if saved is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
  perform koodu_private.assert_finances(p_farm_id);
  perform koodu_private.check_advance_expenses(p_farm_id);
  update public.farms f set revision=f.revision+1 where f.id=p_farm_id;
  insert into public.operation_receipts(farm_id,request_id,actor_id,action,payload,result)
    values(p_farm_id,p_request_id,u,p_action,d,jsonb_build_object('ok',true,'record',saved));
  return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',jsonb_build_object('ok',true,'record',saved),'replayed',false);
end $$;

revoke all on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) to authenticated;
commit;
