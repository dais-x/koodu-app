-- Add:
-- 1. GPay account last 4 digits on public.contacts
-- 2. Destinations master table (linked from trips, seeded from existing destinations)
-- 3. Piglets and damaged pigs support on public.sales (count, individual weights, discount, rate per group)
-- 4. Maintenance trip expense category
-- 5. Loader 1 (co_driver_pay_paise) and Loader 2 (loader_pay_paise) trip pay owed to employee accounts
-- 6. On-the-fly vehicle and destination creation in saveTrip
begin;

-- 1. GPay last 4 digits on F. contacts
alter table public.contacts
  add column gpay_last4 text not null default ''
    check (gpay_last4 = '' or gpay_last4 ~ '^[0-9]{4}$');

-- 2. Destinations master table
create table public.destinations (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (farm_id, id)
);

create unique index destinations_name_unique
  on public.destinations (farm_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g')));
alter table public.destinations enable row level security;
create policy member_read on public.destinations for select to authenticated using (koodu_private.is_member(farm_id));
revoke all on public.destinations from public, anon, authenticated;
grant select on public.destinations to authenticated;

-- Seed destinations from existing trips
insert into public.destinations (farm_id, name, description)
  select distinct on (t.farm_id, lower(koodu_private.clean(t.destination)))
    t.farm_id,
    koodu_private.clean(t.destination),
    ''
  from public.trips t
  where koodu_private.clean(t.destination) <> ''
  order by t.farm_id, lower(koodu_private.clean(t.destination)), t.created_at, t.id;

alter table public.trips add column destination_id text;
update public.trips t
  set destination_id = d.id
  from public.destinations d
  where d.farm_id = t.farm_id
    and lower(koodu_private.clean(d.name)) = lower(koodu_private.clean(t.destination));
alter table public.trips
  add constraint trips_destination_fk foreign key (farm_id, destination_id) references public.destinations(farm_id, id);
create index trips_destination_idx on public.trips (farm_id, destination_id);

-- 3. Maintenance expense category for existing farms and bootstrap
insert into public.expense_categories (farm_id, id, name, description)
  select f.id, 'expense-maintenance', 'Maintenance', 'Vehicle maintenance and repairs'
  from public.farms f
  where not exists (
    select 1 from public.expense_categories e
    where e.farm_id = f.id and (e.id = 'expense-maintenance' or lower(e.name) = 'maintenance')
  );

do $$ declare c record; begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.financial_transactions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%expense_kind%'
  loop
    execute format('alter table public.financial_transactions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.financial_transactions
  add constraint financial_transactions_expense_kind_check
  check (expense_kind is null or expense_kind in ('fuel','food','tolls','maintenance','other'));

-- 4. Loader 1 (co_driver) and Loader 2 (loader) agreed pay per trip
alter table public.trips
  add column co_driver_pay_paise bigint check (co_driver_pay_paise between 0 and 9007199254740991),
  add column loader_pay_paise bigint check (loader_pay_paise between 0 and 9007199254740991);

-- 5. Piglets and damaged pigs on sales (optional alongside regular pigs; at least one group required)
alter table public.sales
  add column piglet_count integer not null default 0,
  add column piglet_weights_hundredths jsonb not null default '[]'::jsonb,
  add column piglet_weight_hundredths bigint not null default 0,
  add column piglet_discount_weight_hundredths bigint not null default 0,
  add column piglet_rate_paise bigint not null default 0,
  add column damaged_count integer not null default 0,
  add column damaged_weights_hundredths jsonb not null default '[]'::jsonb,
  add column damaged_weight_hundredths bigint not null default 0,
  add column damaged_discount_weight_hundredths bigint not null default 0,
  add column damaged_rate_paise bigint not null default 0;

do $$ declare c record; begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.sales'::regclass and contype = 'c'
      and (conname in ('sales_pig_count_check','sales_pig_weights_check','sales_discount_weight_check','sales_total_paise_check')
        or pg_get_constraintdef(oid) like '%weight_hundredths > 0%'
        or pg_get_constraintdef(oid) like '%rate_paise > 0%'
        or pg_get_constraintdef(oid) like '%total_paise > 0%'
        or pg_get_constraintdef(oid) like '%weight_hundredths::numeric * rate_paise%')
  loop
    execute format('alter table public.sales drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.sales alter column weight_hundredths set default 0;
alter table public.sales alter column rate_paise set default 0;
alter table public.sales drop column total_paise;

alter table public.sales
  add constraint sales_pig_count_check check (pig_count is null or pig_count between 0 and 500),
  add constraint sales_pig_weights_check check (
    jsonb_typeof(pig_weights_hundredths) = 'array'
    and (
      ((pig_count is null or pig_count = 0) and jsonb_array_length(pig_weights_hundredths) = 0)
      or (pig_count is not null and pig_count > 0 and jsonb_array_length(pig_weights_hundredths) = pig_count)
    )
  ),
  add constraint sales_weight_nonneg_check check (weight_hundredths >= 0 and rate_paise >= 0),
  add constraint sales_discount_weight_check check (
    discount_weight_hundredths >= 0
    and (weight_hundredths = 0 or discount_weight_hundredths < weight_hundredths)
    and (weight_hundredths > 0 or discount_weight_hundredths = 0)
  ),
  add constraint sales_piglet_check check (
    piglet_count between 0 and 500
    and jsonb_typeof(piglet_weights_hundredths) = 'array'
    and jsonb_array_length(piglet_weights_hundredths) = piglet_count
    and piglet_weight_hundredths >= 0
    and piglet_rate_paise >= 0
    and piglet_discount_weight_hundredths >= 0
    and (piglet_weight_hundredths = 0 or piglet_discount_weight_hundredths < piglet_weight_hundredths)
    and (piglet_weight_hundredths > 0 or (piglet_discount_weight_hundredths = 0 and piglet_rate_paise = 0))
  ),
  add constraint sales_damaged_check check (
    damaged_count between 0 and 500
    and jsonb_typeof(damaged_weights_hundredths) = 'array'
    and jsonb_array_length(damaged_weights_hundredths) = damaged_count
    and damaged_weight_hundredths >= 0
    and damaged_rate_paise >= 0
    and damaged_discount_weight_hundredths >= 0
    and (damaged_weight_hundredths = 0 or damaged_discount_weight_hundredths < damaged_weight_hundredths)
    and (damaged_weight_hundredths > 0 or (damaged_discount_weight_hundredths = 0 and damaged_rate_paise = 0))
  ),
  add constraint sales_any_weight_check check (
    weight_hundredths + piglet_weight_hundredths + damaged_weight_hundredths > 0
  ),
  add column total_paise bigint generated always as (
    round((weight_hundredths - discount_weight_hundredths)::numeric * rate_paise / 100)::bigint
    + round((piglet_weight_hundredths - piglet_discount_weight_hundredths)::numeric * piglet_rate_paise / 100)::bigint
    + round((damaged_weight_hundredths - damaged_discount_weight_hundredths)::numeric * damaged_rate_paise / 100)::bigint
  ) stored;

alter table public.sales
  add constraint sales_total_paise_check check (total_paise > 0);

-- 6. Update bootstrap to include Maintenance expense category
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
    (f, 'expense-fuel', 'Fuel'), (f, 'expense-food', 'Driver Food'), (f, 'expense-tolls', 'Tolls'),
    (f, 'expense-maintenance', 'Maintenance'), (f, 'expense-rent', 'Rent'), (f, 'expense-other', 'Other');
  return f;
end $$;

-- 7. Update require_active and assert_finances (salary covers Driver, Loader 1 and Loader 2!)
create or replace function koodu_private.require_active(f uuid, table_name text, record_id text)
returns void language plpgsql set search_path = '' as $$
declare present boolean; begin
  if table_name not in ('tasks','payment_modes','expense_categories','vehicles','employees','contacts','destinations') then
    raise exception 'Invalid reference type.';
  end if;
  execute format('select exists(select 1 from public.%I where farm_id=$1 and id=$2 and active)', table_name)
    into present using f, record_id;
  if not present then
    raise exception 'Choose an active % record.', replace(table_name, '_', ' ') using errcode = '23514';
  end if;
end $$;

create or replace function koodu_private.assert_finances(f uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists(select 1 from public.sales s join public.financial_transactions t on (t.farm_id,t.sale_id)=(s.farm_id,s.id) where s.farm_id=f group by s.id,s.total_paise,s.date having sum(t.amount_paise)>s.total_paise or min(t.date)<s.date) then
    raise exception 'Collections cannot exceed the sale total or predate the sale.' using errcode='23514';
  end if;
  if exists(select 1 from public.purchases p join public.financial_transactions t on (t.farm_id,t.purchase_id)=(p.farm_id,p.id) where p.farm_id=f group by p.id,p.amount_paise,p.date having sum(t.amount_paise)>p.amount_paise or min(t.date)<p.date) then
    raise exception 'Payments cannot exceed the purchase amount or predate the entry.' using errcode='23514';
  end if;
  if exists(
    select 1 from public.financial_transactions t
    where t.farm_id = f and t.source = 'salary'
    group by t.driver_id
    having sum(t.amount_paise) > coalesce((
      select sum(
        case when tr.driver_id = t.driver_id then coalesce(tr.salary_paise, 0) else 0 end
        + case when tr.co_driver_id = t.driver_id then coalesce(tr.co_driver_pay_paise, 0) else 0 end
        + case when tr.loader_id = t.driver_id then coalesce(tr.loader_pay_paise, 0) else 0 end
      )
      from public.trips tr where tr.farm_id = f
    ), 0)
  ) then
    raise exception 'Salary payments cannot exceed the employee’s agreed trip pay.' using errcode='23514';
  end if;
end $$;

-- 8. Update snapshot to include destinations
create or replace function public.koodu_snapshot(p_farm_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare output jsonb; rows jsonb; t text; begin
  if not koodu_private.is_member(p_farm_id) then raise exception 'You do not have access to this farm.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(p_farm_id::text,0));
  select jsonb_build_object('farm',to_jsonb(f),'role',(select role from public.farm_members where farm_id=p_farm_id and user_id=auth.uid())) into output from public.farms f where f.id=p_farm_id;
  foreach t in array array['tasks','payment_modes','expense_categories','vehicles','destinations','employees','contacts','attendance','sales','trips','purchases','financial_transactions','cash_advances','advance_matches','advance_expenses'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by created_at,id),''[]''::jsonb) from public.%I r where farm_id=$1',t) into rows using p_farm_id;
    output := output||jsonb_build_object(t,rows);
  end loop;
  return output;
end $$;

-- 9. Wrap koodu_mutate for destinations, gpay_last4, piglets/damaged pigs, maintenance & loader pay, on-the-fly adds
alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_contacts_v1;
alter function public.mutate_contacts_v1(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_contacts_v1(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb;
  record_id text := nullif(d->>'id','');
  v_name text; v_details text; v_gpay text; v_active boolean; v_used boolean := false;
  v_contact_id text; v_contact_name text; v_contact_details text; v_contact_gpay text;
  v_date date; v_notes text; v_kind text; v_cat text;
  v_mode text; v_initial bigint; v_amount bigint;
  -- Sales groups
  v_pig_count integer := 0; v_pig_weights jsonb := '[]'::jsonb; v_pig_w bigint := 0; v_pig_d bigint := 0; v_pig_r bigint := 0;
  v_piglet_count integer := 0; v_piglet_weights jsonb := '[]'::jsonb; v_piglet_w bigint := 0; v_piglet_d bigint := 0; v_piglet_r bigint := 0;
  v_damaged_count integer := 0; v_damaged_weights jsonb := '[]'::jsonb; v_damaged_w bigint := 0; v_damaged_d bigint := 0; v_damaged_r bigint := 0;
  v_elem jsonb; v_elem_h bigint; v_count_text text;
  -- Trip
  v_vehicle_id text; v_veh_reg text; v_veh_name text;
  v_dest_id text; v_dest_name text;
  v_driver text; v_co text; v_loader text;
  v_salary bigint; v_co_pay bigint; v_loader_pay bigint;
  v_trip_id text; v_exp_key text; v_exp_cat text; v_exp_amt bigint; v_exp_note text;
begin
  if not (
    p_action in ('saveContact','saveSale','savePurchase','saveTrip','recordDriverSalary')
    or (p_action in ('saveMaster','toggleMaster','removeMaster') and d->>'collection' = 'destinations')
  ) then
    return koodu_private.mutate_contacts_v1(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;

  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then
    raise exception 'You do not have permission to change these records.' using errcode='42501';
  end if;
  if p_action in ('saveContact','saveMaster','toggleMaster','removeMaster') and membership not in ('owner','admin') then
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
  when 'saveMaster' then
    v_name := koodu_private.clean(d->>'name');
    if length(v_name) not between 1 and 120 then raise exception 'Enter a destination name within 120 characters.' using errcode='23514'; end if;
    v_details := btrim(coalesce(d->>'description',''));
    if length(v_details) > 500 then raise exception 'Keep description within 500 characters.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.destinations(farm_id,name,description) values(p_farm_id,v_name,v_details) returning to_jsonb(destinations) into saved;
    else
      update public.destinations set name=v_name,description=v_details where farm_id=p_farm_id and id=record_id returning to_jsonb(destinations) into saved;
      if saved is not null then
        update public.trips set destination=v_name where farm_id=p_farm_id and destination_id=record_id;
      end if;
    end if;

  when 'toggleMaster' then
    update public.destinations set active=not active where farm_id=p_farm_id and id=record_id returning to_jsonb(destinations) into saved;

  when 'removeMaster' then
    if record_id is null then raise exception 'Choose a destination to remove.' using errcode='22023'; end if;
    v_used := exists(select 1 from public.trips where farm_id=p_farm_id and destination_id=record_id);
    if v_used then
      raise exception 'This destination is used in existing trips. Deactivate it instead so past reports stay intact.' using errcode='23514';
    end if;
    delete from public.destinations where farm_id=p_farm_id and id=record_id returning to_jsonb(destinations) into saved;

  when 'saveContact' then
    if record_id is not null then
      select to_jsonb(c) into previous from public.contacts c where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This F. contact is no longer available.' using errcode='P0002'; end if;
    end if;
    v_name := koodu_private.strip_f_prefix(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter a contact name within 80 characters.' using errcode='23514'; end if;
    v_details := btrim(coalesce(d->>'details', previous->>'details', ''));
    if length(v_details) > 500 then raise exception 'Keep details within 500 characters.' using errcode='23514'; end if;
    v_gpay := regexp_replace(coalesce(d->>'gpayLast4', previous->>'gpay_last4', ''), '\s', '', 'g');
    if v_gpay <> '' and v_gpay !~ '^[0-9]{4}$' then raise exception 'Enter the last 4 digits of the GPay account, or leave blank.' using errcode='23514'; end if;
    v_active := coalesce(nullif(d->>'active','')::boolean, (previous->>'active')::boolean, true);
    if record_id is null then
      insert into public.contacts(farm_id,code,name,details,gpay_last4,active)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'contact','F',3),v_name,v_details,v_gpay,v_active)
        returning to_jsonb(contacts) into saved;
    else
      update public.contacts set name=v_name,details=v_details,gpay_last4=v_gpay,active=v_active
        where farm_id=p_farm_id and id=record_id returning to_jsonb(contacts) into saved;
    end if;

  when 'savePurchase' then
    v_contact_gpay := regexp_replace(coalesce(d->>'contactGpayLast4',''), '\s', '', 'g');
    if d->>'contactId' = 'new' and v_contact_gpay <> '' and v_contact_gpay !~ '^[0-9]{4}$' then
      raise exception 'Enter the last 4 digits of the GPay account, or leave blank.' using errcode='23514';
    end if;
    saved := koodu_private.mutate_contacts_v1(p_farm_id,p_expected_revision,p_request_id,p_action,d);
    if d->>'contactId' = 'new' and v_contact_gpay <> '' and not coalesce((saved->>'replayed')::boolean, false) then
      update public.contacts set gpay_last4 = v_contact_gpay
        where farm_id = p_farm_id and id = saved->'result'->'record'->>'contact_id';
      return jsonb_set(saved, '{state}', public.koodu_snapshot(p_farm_id));
    end if;
    return saved;

  when 'saveSale' then
    if record_id is not null then
      select to_jsonb(s) into previous from public.sales s where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This sale is no longer available.' using errcode='P0002'; end if;
    end if;
    v_date := (d->>'date')::date;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep sale notes within 500 characters.' using errcode='23514'; end if;

    -- Parse regular pigs (optional if piglets or damaged pigs are entered)
    v_count_text := btrim(coalesce(d->>'pigCount',''));
    if v_count_text <> '' and v_count_text <> '0' then
      if v_count_text !~ '^[1-9][0-9]{0,2}$' then raise exception 'Enter the number of pigs as a whole number between 1 and 500.' using errcode='22023'; end if;
      v_pig_count := v_count_text::integer;
      if jsonb_typeof(d->'pigWeightsKg') is distinct from 'array' or jsonb_array_length(d->'pigWeightsKg') <> v_pig_count then
        raise exception 'Enter the weight for every pig.' using errcode='23514';
      end if;
      for v_elem in select * from jsonb_array_elements(d->'pigWeightsKg') loop
        v_elem_h := koodu_private.hundredths(v_elem #>> '{}');
        if v_elem_h <= 0 then raise exception 'Every pig weight must be above zero.' using errcode='23514'; end if;
        v_pig_w := v_pig_w + v_elem_h;
        v_pig_weights := v_pig_weights || to_jsonb(v_elem_h);
      end loop;
      v_pig_d := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'discountKg','')),''),'0'));
      if v_pig_d >= v_pig_w then raise exception 'Discount kg must be less than the pigs total weight.' using errcode='23514'; end if;
      v_pig_r := koodu_private.hundredths(d->>'pricePerKg');
      if v_pig_r <= 0 then raise exception 'Enter a price per kg above zero for pigs.' using errcode='23514'; end if;
    end if;

    -- Parse piglets (optional)
    v_count_text := btrim(coalesce(d->>'pigletCount',''));
    if v_count_text <> '' and v_count_text <> '0' then
      if v_count_text !~ '^[1-9][0-9]{0,2}$' then raise exception 'Enter the number of piglets as a whole number between 1 and 500.' using errcode='22023'; end if;
      v_piglet_count := v_count_text::integer;
      if jsonb_typeof(d->'pigletWeightsKg') is distinct from 'array' or jsonb_array_length(d->'pigletWeightsKg') <> v_piglet_count then
        raise exception 'Enter the weight for every piglet.' using errcode='23514';
      end if;
      for v_elem in select * from jsonb_array_elements(d->'pigletWeightsKg') loop
        v_elem_h := koodu_private.hundredths(v_elem #>> '{}');
        if v_elem_h <= 0 then raise exception 'Every piglet weight must be above zero.' using errcode='23514'; end if;
        v_piglet_w := v_piglet_w + v_elem_h;
        v_piglet_weights := v_piglet_weights || to_jsonb(v_elem_h);
      end loop;
      v_piglet_d := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'pigletDiscountKg','')),''),'0'));
      if v_piglet_d >= v_piglet_w then raise exception 'Piglet discount kg must be less than the piglets total weight.' using errcode='23514'; end if;
      v_piglet_r := koodu_private.hundredths(d->>'pigletPricePerKg');
      if v_piglet_r <= 0 then raise exception 'Enter a price per kg above zero for piglets.' using errcode='23514'; end if;
    end if;

    -- Parse damaged pigs (optional)
    v_count_text := btrim(coalesce(d->>'damagedCount',''));
    if v_count_text <> '' and v_count_text <> '0' then
      if v_count_text !~ '^[1-9][0-9]{0,2}$' then raise exception 'Enter the number of damaged pigs as a whole number between 1 and 500.' using errcode='22023'; end if;
      v_damaged_count := v_count_text::integer;
      if jsonb_typeof(d->'damagedWeightsKg') is distinct from 'array' or jsonb_array_length(d->'damagedWeightsKg') <> v_damaged_count then
        raise exception 'Enter the weight for every damaged pig.' using errcode='23514';
      end if;
      for v_elem in select * from jsonb_array_elements(d->'damagedWeightsKg') loop
        v_elem_h := koodu_private.hundredths(v_elem #>> '{}');
        if v_elem_h <= 0 then raise exception 'Every damaged pig weight must be above zero.' using errcode='23514'; end if;
        v_damaged_w := v_damaged_w + v_elem_h;
        v_damaged_weights := v_damaged_weights || to_jsonb(v_elem_h);
      end loop;
      v_damaged_d := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'damagedDiscountKg','')),''),'0'));
      if v_damaged_d >= v_damaged_w then raise exception 'Damaged pig discount kg must be less than the damaged pigs total weight.' using errcode='23514'; end if;
      v_damaged_r := koodu_private.hundredths(d->>'damagedPricePerKg');
      if v_damaged_r <= 0 then raise exception 'Enter a price per kg above zero for damaged pigs.' using errcode='23514'; end if;
    end if;

    if v_pig_w + v_piglet_w + v_damaged_w <= 0 then
      raise exception 'Add at least one pig, piglet, or damaged pig.' using errcode='23514';
    end if;

    v_contact_id := nullif(d->>'contactId','');
    if v_contact_id = 'new' then
      v_contact_name := koodu_private.strip_f_prefix(d->>'contactName');
      if length(v_contact_name) not between 1 and 80 then raise exception 'Enter a contact name within 80 characters.' using errcode='23514'; end if;
      v_contact_details := btrim(coalesce(d->>'contactDetails',''));
      if length(v_contact_details) > 500 then raise exception 'Keep contact details within 500 characters.' using errcode='23514'; end if;
      v_contact_gpay := regexp_replace(coalesce(d->>'contactGpayLast4',''), '\s', '', 'g');
      if v_contact_gpay <> '' and v_contact_gpay !~ '^[0-9]{4}$' then raise exception 'Enter the last 4 digits of the GPay account, or leave blank.' using errcode='23514'; end if;
      insert into public.contacts(farm_id,code,name,details,gpay_last4)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'contact','F',3),v_contact_name,v_contact_details,v_contact_gpay)
        returning id into v_contact_id;
    elsif v_contact_id is null or not exists(select 1 from public.contacts where farm_id=p_farm_id and id=v_contact_id) then
      raise exception 'Choose an F. contact.' using errcode='23514';
    end if;

    if record_id is null then
      insert into public.sales(
        farm_id,code,date,contact_id,
        pig_count,pig_weights_hundredths,weight_hundredths,discount_weight_hundredths,rate_paise,
        piglet_count,piglet_weights_hundredths,piglet_weight_hundredths,piglet_discount_weight_hundredths,piglet_rate_paise,
        damaged_count,damaged_weights_hundredths,damaged_weight_hundredths,damaged_discount_weight_hundredths,damaged_rate_paise,
        notes
      ) values (
        p_farm_id,koodu_private.next_code(p_farm_id,'sale','SAL'),v_date,v_contact_id,
        nullif(v_pig_count,0),v_pig_weights,v_pig_w,v_pig_d,v_pig_r,
        v_piglet_count,v_piglet_weights,v_piglet_w,v_piglet_d,v_piglet_r,
        v_damaged_count,v_damaged_weights,v_damaged_w,v_damaged_d,v_damaged_r,
        v_notes
      ) returning to_jsonb(sales) into saved;
      v_initial := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'amountReceived','')),''),'0'));
      if v_initial > 0 then
        perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
        insert into public.financial_transactions(farm_id,source,sale_id,date,amount_paise,payment_mode_id,notes)
          values(p_farm_id,'sales',saved->>'id',v_date,v_initial,d->>'paymentModeId','Initial collection recorded with sale.');
      end if;
    else
      update public.sales set
        date=v_date,contact_id=v_contact_id,
        pig_count=nullif(v_pig_count,0),pig_weights_hundredths=v_pig_weights,weight_hundredths=v_pig_w,discount_weight_hundredths=v_pig_d,rate_paise=v_pig_r,
        piglet_count=v_piglet_count,piglet_weights_hundredths=v_piglet_weights,piglet_weight_hundredths=v_piglet_w,piglet_discount_weight_hundredths=v_piglet_d,piglet_rate_paise=v_piglet_r,
        damaged_count=v_damaged_count,damaged_weights_hundredths=v_damaged_weights,damaged_weight_hundredths=v_damaged_w,damaged_discount_weight_hundredths=v_damaged_d,damaged_rate_paise=v_damaged_r,
        notes=v_notes
      where farm_id=p_farm_id and id=record_id returning to_jsonb(sales) into saved;
    end if;

  when 'saveTrip' then
    if record_id is not null then
      select to_jsonb(t) into previous from public.trips t where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This trip is no longer available.' using errcode='P0002'; end if;
    end if;
    v_date := (d->>'date')::date;
    -- On-the-fly vehicle add
    v_vehicle_id := nullif(d->>'vehicleId','');
    if v_vehicle_id = 'new' then
      v_veh_reg := upper(koodu_private.clean(d->>'vehicleRegistration'));
      if v_veh_reg !~ '^[A-Z0-9 -]{5,20}$' then raise exception 'Use 5–20 letters, numbers, spaces or hyphens for the registration.' using errcode='23514'; end if;
      v_veh_name := koodu_private.clean(coalesce(d->>'vehicleName',''));
      insert into public.vehicles(farm_id,registration,name) values(p_farm_id,v_veh_reg,v_veh_name) returning id into v_vehicle_id;
    elsif v_vehicle_id is null then
      raise exception 'Choose a vehicle.' using errcode='23514';
    elsif v_vehicle_id is distinct from previous->>'vehicle_id' then
      perform koodu_private.require_active(p_farm_id,'vehicles',v_vehicle_id);
    end if;

    -- On-the-fly destination add (or select existing)
    v_dest_id := nullif(d->>'destinationId','');
    if v_dest_id = 'new' then
      v_dest_name := koodu_private.clean(d->>'destinationName');
      if length(v_dest_name) not between 1 and 120 then raise exception 'Enter a destination name within 120 characters.' using errcode='23514'; end if;
      select id into v_dest_id from public.destinations where farm_id=p_farm_id and lower(koodu_private.clean(name))=lower(v_dest_name) limit 1;
      if v_dest_id is null then
        insert into public.destinations(farm_id,name,description) values(p_farm_id,v_dest_name,'') returning id, name into v_dest_id, v_dest_name;
      else
        select name into v_dest_name from public.destinations where farm_id=p_farm_id and id=v_dest_id;
      end if;
    elsif v_dest_id is not null then
      if v_dest_id is distinct from previous->>'destination_id' then
        perform koodu_private.require_active(p_farm_id,'destinations',v_dest_id);
      end if;
      select name into v_dest_name from public.destinations where farm_id=p_farm_id and id=v_dest_id;
    else
      v_dest_name := koodu_private.clean(d->>'destination');
      if length(v_dest_name) not between 1 and 120 then raise exception 'Choose a destination.' using errcode='23514'; end if;
      select id into v_dest_id from public.destinations where farm_id=p_farm_id and lower(koodu_private.clean(name))=lower(v_dest_name) limit 1;
      if v_dest_id is null then
        insert into public.destinations(farm_id,name,description) values(p_farm_id,v_dest_name,'') returning id, name into v_dest_id, v_dest_name;
      else
        select name into v_dest_name from public.destinations where farm_id=p_farm_id and id=v_dest_id;
      end if;
    end if;

    v_driver := nullif(d->>'driverId','');
    v_co := nullif(d->>'coDriverId','');
    v_loader := nullif(d->>'loaderId','');
    if v_driver is null then raise exception 'Choose an active driver.' using errcode='23514'; end if;
    if v_driver is distinct from previous->>'driver_id' then perform koodu_private.require_active(p_farm_id,'employees',v_driver); end if;
    if v_co is not null and v_co is distinct from previous->>'co_driver_id' then perform koodu_private.require_active(p_farm_id,'employees',v_co); end if;
    if v_loader is not null and v_loader is distinct from previous->>'loader_id' then perform koodu_private.require_active(p_farm_id,'employees',v_loader); end if;
    if (v_co is not null and v_co = v_driver) or (v_loader is not null and v_loader = v_driver) or (v_co is not null and v_loader is not null and v_co = v_loader) then
      raise exception 'Choose different people for driver, loader 1 and loader 2.' using errcode='23514';
    end if;

    v_salary := case when nullif(btrim(coalesce(d->>'salary','')),'') is null then null else koodu_private.hundredths(d->>'salary') end;
    v_co_pay := case when v_co is null or nullif(btrim(coalesce(d->>'coDriverPay','')),'') is null then null else koodu_private.hundredths(d->>'coDriverPay') end;
    v_loader_pay := case when v_loader is null or nullif(btrim(coalesce(d->>'loaderPay','')),'') is null then null else koodu_private.hundredths(d->>'loaderPay') end;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 500 then raise exception 'Keep trip notes within 500 characters.' using errcode='23514'; end if;

    if record_id is null then
      insert into public.trips(farm_id,code,date,vehicle_id,driver_id,co_driver_id,loader_id,destination_id,destination,salary_paise,co_driver_pay_paise,loader_pay_paise,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'trip','TRP'),v_date,v_vehicle_id,v_driver,v_co,v_loader,v_dest_id,v_dest_name,v_salary,v_co_pay,v_loader_pay,v_notes)
        returning to_jsonb(trips) into saved;
    else
      update public.trips set date=v_date,vehicle_id=v_vehicle_id,driver_id=v_driver,co_driver_id=v_co,loader_id=v_loader,destination_id=v_dest_id,destination=v_dest_name,salary_paise=v_salary,co_driver_pay_paise=v_co_pay,loader_pay_paise=v_loader_pay,notes=v_notes
        where farm_id=p_farm_id and id=record_id returning to_jsonb(trips) into saved;
    end if;

    v_trip_id := saved->>'id';
    foreach v_exp_key in array array['fuel','food','tolls','maintenance','other'] loop
      v_exp_amt := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>v_exp_key,'')),''),'0'));
      v_exp_cat := 'expense-' || v_exp_key;
      if v_exp_amt = 0 then
        delete from public.financial_transactions where farm_id=p_farm_id and trip_id=v_trip_id and expense_kind=v_exp_key;
      else
        if not exists(select 1 from public.financial_transactions where farm_id=p_farm_id and trip_id=v_trip_id and expense_kind=v_exp_key) then
          perform koodu_private.require_active(p_farm_id,'expense_categories',v_exp_cat);
        end if;
        v_exp_note := case when v_exp_key='other' then btrim(coalesce(d->>'otherNote','')) else '' end;
        if exists(select 1 from public.financial_transactions where farm_id=p_farm_id and trip_id=v_trip_id and expense_kind=v_exp_key) then
          update public.financial_transactions set date=v_date,amount_paise=v_exp_amt,notes=v_exp_note
            where farm_id=p_farm_id and trip_id=v_trip_id and expense_kind=v_exp_key;
        else
          insert into public.financial_transactions(farm_id,source,trip_id,expense_kind,category_id,date,amount_paise,notes)
            values(p_farm_id,'fleet',v_trip_id,v_exp_key,v_exp_cat,v_date,v_exp_amt,v_exp_note);
        end if;
      end if;
    end loop;

  when 'recordDriverSalary' then
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_notes := btrim(coalesce(d->>'notes',''));
    if length(v_notes) > 250 then raise exception 'Keep payment notes within 250 characters.' using errcode='23514'; end if;
    if record_id is not null then
      select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='salary';
      if previous is null then raise exception 'This salary payment is no longer available.' using errcode='P0002'; end if;
      if v_mode is distinct from previous->>'payment_mode_id' then perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode); end if;
      update public.financial_transactions set date=v_date,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
        where farm_id=p_farm_id and id=record_id and source='salary' returning to_jsonb(financial_transactions) into saved;
    else
      v_driver := nullif(d->>'driverId','');
      if v_driver is null or not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_driver) then
        raise exception 'Choose a valid employee.' using errcode='23514';
      end if;
      perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
      insert into public.financial_transactions(farm_id,source,driver_id,date,amount_paise,payment_mode_id,notes)
        values(p_farm_id,'salary',v_driver,v_date,v_amount,v_mode,v_notes) returning to_jsonb(financial_transactions) into saved;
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
