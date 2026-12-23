-- Unified people roster: drivers are employees; trips record driver, co-driver and loader.
-- Existing drivers are converted to employees and all fleet references are repointed.
begin;

create temp table _koodu_driver_map (
  driver_id text not null,
  farm_id uuid not null,
  employee_id text not null,
  primary key (farm_id, driver_id)
) on commit drop;

do $$
declare d record; new_id text;
begin
  for d in select * from public.drivers order by farm_id, created_at, id loop
    new_id := d.id;
    if exists (select 1 from public.employees e where e.farm_id = d.farm_id and e.id = new_id) then
      new_id := gen_random_uuid()::text;
    end if;
    insert into public.employees(farm_id, id, code, name, tags, details, active, created_at)
      values (
        d.farm_id,
        new_id,
        koodu_private.next_code(d.farm_id, 'employee', 'EMP', 3),
        koodu_private.clean(d.name),
        'E',
        btrim(coalesce(d.description, '')),
        d.active,
        coalesce(d.created_at, now())
      );
    insert into _koodu_driver_map(driver_id, farm_id, employee_id)
      values (d.id, d.farm_id, new_id);
  end loop;
end $$;

alter table public.trips
  add column co_driver_id text,
  add column loader_id text;

update public.vehicles v
  set driver_id = m.employee_id
  from _koodu_driver_map m
  where m.farm_id = v.farm_id and m.driver_id = v.driver_id;

update public.trips t
  set driver_id = m.employee_id
  from _koodu_driver_map m
  where m.farm_id = t.farm_id and m.driver_id = t.driver_id;

update public.financial_transactions t
  set driver_id = m.employee_id
  from _koodu_driver_map m
  where m.farm_id = t.farm_id and m.driver_id = t.driver_id;

do $$
declare fk record;
begin
  for fk in
    select conrelid::regclass as table_name, conname
    from pg_constraint
    where contype = 'f' and confrelid = 'public.drivers'::regclass
  loop
    execute format('alter table %s drop constraint %I', fk.table_name, fk.conname);
  end loop;
end $$;

drop table public.drivers;

alter table public.vehicles
  add constraint vehicles_driver_fk foreign key (farm_id, driver_id) references public.employees(farm_id, id);
alter table public.trips
  add constraint trips_driver_fk foreign key (farm_id, driver_id) references public.employees(farm_id, id),
  add constraint trips_co_driver_fk foreign key (farm_id, co_driver_id) references public.employees(farm_id, id),
  add constraint trips_loader_fk foreign key (farm_id, loader_id) references public.employees(farm_id, id),
  add constraint trips_crew_distinct check (
    (co_driver_id is null or co_driver_id is distinct from driver_id)
    and (loader_id is null or loader_id is distinct from driver_id)
    and (co_driver_id is null or loader_id is null or co_driver_id is distinct from loader_id)
  );
alter table public.financial_transactions
  add constraint financial_transactions_driver_fk foreign key (farm_id, driver_id) references public.employees(farm_id, id);

create index trips_co_driver_idx on public.trips(farm_id, co_driver_id);
create index trips_loader_idx on public.trips(farm_id, loader_id);

create or replace function koodu_private.require_active(f uuid, table_name text, record_id text)
returns void language plpgsql set search_path = '' as $$
declare present boolean; begin
  if table_name not in ('tasks','payment_modes','expense_categories','vehicles','employees') then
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
  if exists(select 1 from public.financial_transactions t where t.farm_id=f and t.source='salary' group by t.driver_id having sum(t.amount_paise) > coalesce((select sum(salary_paise) from public.trips tr where tr.farm_id=f and tr.driver_id=t.driver_id),0)) then
    raise exception 'Salary payments cannot exceed the driver’s agreed trip pay.' using errcode='23514';
  end if;
  if exists(select 1 from public.vehicles v join public.employees e on (e.farm_id,e.id)=(v.farm_id,v.driver_id) where v.farm_id=f and v.active and not e.active) then
    raise exception 'Reassign active vehicles before deactivating this driver.' using errcode='23514';
  end if;
end $$;

create or replace function public.koodu_snapshot(p_farm_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare output jsonb; rows jsonb; t text; begin
  if not koodu_private.is_member(p_farm_id) then raise exception 'You do not have access to this farm.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(p_farm_id::text,0));
  select jsonb_build_object('farm',to_jsonb(f),'role',(select role from public.farm_members where farm_id=p_farm_id and user_id=auth.uid())) into output from public.farms f where f.id=p_farm_id;
  foreach t in array array['tasks','payment_modes','expense_categories','vehicles','employees','attendance','customers','sales','trips','vendors','purchases','financial_transactions','cash_advances','advance_matches','advance_expenses'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by created_at,id),''[]''::jsonb) from public.%I r where farm_id=$1',t) into rows using p_farm_id;
    output := output||jsonb_build_object(t,rows);
  end loop;
  return output;
end $$;

alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_people;
alter function public.mutate_people(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_people(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb;
  record_id text := nullif(d->>'id','');
  table_name text; reference_id text; v_driver text; v_co text; v_loader text;
  v_amount bigint; v_date date; v_notes text; v_mode text; v_kind text; created_id text;
  v_name text; v_registration text; v_payment public.financial_transactions;
begin
  if p_action not in ('saveMaster','toggleMaster','saveTrip','recordDriverSalary') then
    return koodu_private.mutate_people(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;
  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then
    raise exception 'You do not have permission to change these records.' using errcode='42501';
  end if;
  if p_action in ('saveMaster','toggleMaster') and membership not in ('owner','admin') then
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
    table_name := case d->>'collection'
      when 'tasks' then 'tasks'
      when 'payments' then 'payment_modes'
      when 'expenses' then 'expense_categories'
      when 'vehicles' then 'vehicles'
    end;
    if table_name is null then raise exception 'Unknown reference list.' using errcode='22023'; end if;
    if record_id is not null then
      execute format('select to_jsonb(r) from public.%I r where farm_id=$1 and id=$2',table_name) into previous using p_farm_id,record_id;
      if previous is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
    end if;
    if table_name='vehicles' then
      reference_id := nullif(d->>'driverId','');
      if reference_id is not null and reference_id is distinct from previous->>'driver_id' then
        perform koodu_private.require_active(p_farm_id,'employees',reference_id);
      end if;
      v_registration := upper(koodu_private.clean(d->>'registration'));
      v_name := koodu_private.clean(d->>'name');
      if record_id is null then
        insert into public.vehicles(farm_id,registration,name,driver_id)
          values(p_farm_id,v_registration,v_name,reference_id) returning to_jsonb(vehicles) into saved;
      else
        update public.vehicles set registration=v_registration,name=v_name,driver_id=reference_id
          where farm_id=p_farm_id and id=record_id returning to_jsonb(vehicles) into saved;
      end if;
    elsif record_id is null then
      execute format('insert into public.%I(farm_id,name,description) values($1,$2,$3) returning to_jsonb(%I)',table_name,table_name)
        into saved using p_farm_id,koodu_private.clean(d->>'name'),btrim(coalesce(d->>'description',''));
    else
      execute format('update public.%I set name=$3,description=$4 where farm_id=$1 and id=$2 returning to_jsonb(%I)',table_name,table_name)
        into saved using p_farm_id,record_id,koodu_private.clean(d->>'name'),btrim(coalesce(d->>'description',''));
    end if;
  when 'toggleMaster' then
    table_name := case d->>'collection'
      when 'tasks' then 'tasks'
      when 'payments' then 'payment_modes'
      when 'expenses' then 'expense_categories'
      when 'vehicles' then 'vehicles'
    end;
    if table_name is null then raise exception 'Unknown reference list.' using errcode='22023'; end if;
    execute format('update public.%I set active=not active where farm_id=$1 and id=$2 returning to_jsonb(%I)',table_name,table_name)
      into saved using p_farm_id,record_id;
  when 'saveTrip' then
    if record_id is not null then
      select to_jsonb(t) into previous from public.trips t where farm_id=p_farm_id and id=record_id;
      if previous is null then raise exception 'This trip is no longer available.' using errcode='P0002'; end if;
    end if;
    if d->>'vehicleId' is distinct from previous->>'vehicle_id' then
      perform koodu_private.require_active(p_farm_id,'vehicles',d->>'vehicleId');
    end if;
    v_driver := nullif(d->>'driverId','');
    if v_driver is null then raise exception 'Choose a driver.' using errcode='23514'; end if;
    if record_id is null or v_driver is distinct from previous->>'driver_id' then
      perform koodu_private.require_active(p_farm_id,'employees',v_driver);
    end if;
    v_co := nullif(d->>'coDriverId','');
    if v_co is not null and (record_id is null or v_co is distinct from previous->>'co_driver_id') then
      perform koodu_private.require_active(p_farm_id,'employees',v_co);
    end if;
    v_loader := nullif(d->>'loaderId','');
    if v_loader is not null and (record_id is null or v_loader is distinct from previous->>'loader_id') then
      perform koodu_private.require_active(p_farm_id,'employees',v_loader);
    end if;
    if (v_co is not null and v_co = v_driver)
      or (v_loader is not null and v_loader = v_driver)
      or (v_co is not null and v_loader is not null and v_co = v_loader) then
      raise exception 'Choose different people for driver, co-driver and loader.' using errcode='23514';
    end if;
    v_amount := case when nullif(d->>'salary','') is null then null else koodu_private.hundredths(d->>'salary') end;
    if record_id is null then
      insert into public.trips(farm_id,code,date,vehicle_id,driver_id,co_driver_id,loader_id,destination,salary_paise,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'trip','TRP'),(d->>'date')::date,d->>'vehicleId',v_driver,v_co,v_loader,btrim(d->>'destination'),v_amount,btrim(coalesce(d->>'notes','')))
        returning to_jsonb(trips) into saved;
    else
      update public.trips set date=(d->>'date')::date,vehicle_id=d->>'vehicleId',driver_id=v_driver,co_driver_id=v_co,loader_id=v_loader,destination=btrim(d->>'destination'),salary_paise=v_amount,notes=btrim(coalesce(d->>'notes',''))
        where farm_id=p_farm_id and id=record_id returning to_jsonb(trips) into saved;
    end if;
    created_id := saved->>'id';
    foreach v_kind in array array['fuel','food','tolls','other'] loop
      v_amount := koodu_private.hundredths(coalesce(nullif(d->>v_kind,''),'0'));
      reference_id := 'expense-'||v_kind;
      if v_amount=0 then
        delete from public.financial_transactions where farm_id=p_farm_id and trip_id=created_id and source='fleet' and expense_kind=v_kind;
      else
        if not exists(select 1 from public.financial_transactions where farm_id=p_farm_id and trip_id=created_id and source='fleet' and expense_kind=v_kind) then
          perform koodu_private.require_active(p_farm_id,'expense_categories',reference_id);
        end if;
        insert into public.financial_transactions(farm_id,source,trip_id,expense_kind,category_id,date,amount_paise,notes)
          values(p_farm_id,'fleet',created_id,v_kind,reference_id,(d->>'date')::date,v_amount,case when v_kind='other' then btrim(coalesce(d->>'otherNote','')) else '' end)
          on conflict(farm_id,trip_id,expense_kind) where source='fleet' do update set date=excluded.date,amount_paise=excluded.amount_paise,notes=excluded.notes;
      end if;
    end loop;
  when 'recordDriverSalary' then
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if record_id is not null then
      select * into v_payment from public.financial_transactions where farm_id=p_farm_id and id=record_id and source='salary';
      if v_payment.id is null then raise exception 'This salary payment is no longer available.' using errcode='P0002'; end if;
      if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
      if v_mode is distinct from v_payment.payment_mode_id then
        perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
      end if;
      v_notes := btrim(coalesce(d->>'notes', v_payment.notes, ''));
      if length(v_notes) > 250 then raise exception 'Keep payment notes within 250 characters.' using errcode='23514'; end if;
      update public.financial_transactions set date=v_date,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
        where farm_id=p_farm_id and id=record_id and source='salary' returning to_jsonb(financial_transactions) into saved;
    else
      perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
      v_driver := nullif(d->>'driverId','');
      if v_driver is null or not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_driver) then
        raise exception 'This driver is no longer available.' using errcode='23514';
      end if;
      if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
      v_notes := btrim(coalesce(d->>'notes',''));
      if length(v_notes) > 250 then raise exception 'Keep payment notes within 250 characters.' using errcode='23514'; end if;
      insert into public.financial_transactions(farm_id,source,driver_id,date,amount_paise,payment_mode_id,notes)
        values(p_farm_id,'salary',v_driver,v_date,v_amount,v_mode,v_notes)
        returning to_jsonb(financial_transactions) into saved;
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
