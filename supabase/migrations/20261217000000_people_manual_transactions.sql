-- People tags/details, manual cash transactions and edit actions for existing records.
-- Keeps the schema changes small: two columns on employees and two on financial_transactions.
begin;

alter table public.employees
  add column tags text not null default 'E' check (tags ~ '^[A-Z]{1,6}$'),
  add column details text not null default '' check (length(details) <= 500);

alter table public.financial_transactions
  add column direction text check (direction in ('in','out')),
  add column party_id text;

alter table public.financial_transactions
  add constraint financial_transactions_party_fk
  foreign key (farm_id, party_id) references public.employees(farm_id, id);

do $$ declare c record; begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.financial_transactions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%''sales''%'
  loop
    execute format('alter table public.financial_transactions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.financial_transactions
  add constraint financial_transactions_source_check
  check (source in ('sales','purchases','fleet','salary','manual'));

alter table public.financial_transactions
  add constraint financial_transactions_source_shape_check
  check (
    (source='manual' and direction in ('in','out') and party_id is not null
      and sale_id is null and purchase_id is null and trip_id is null and driver_id is null
      and expense_kind is null and payment_mode_id is not null
      and length(btrim(notes)) between 1 and 250)
    or (source='sales' and direction is null and party_id is null and sale_id is not null and purchase_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='purchases' and direction is null and party_id is null and purchase_id is not null and sale_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='salary' and direction is null and party_id is null and driver_id is not null and sale_id is null and purchase_id is null and trip_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='fleet' and direction is null and party_id is null and trip_id is not null and sale_id is null and purchase_id is null and driver_id is null and expense_kind is not null and category_id is not null and payment_mode_id is null)
  );

-- Preserve the established dispatcher chain and add edit/manual actions in a new wrapper.
alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_with_advances;
alter function public.mutate_with_advances(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_with_advances(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb; reply jsonb;
  record_id text := nullif(d->>'id','');
  v_date date; v_amount bigint; v_direction text; v_party text; v_mode text; v_category text; v_notes text;
  v_name text; v_contact text; v_tags text; v_details text; v_active boolean;
begin
  if p_action = 'saveAttendance' and record_id is null then
    reply := koodu_private.mutate_with_advances(p_farm_id,p_expected_revision,p_request_id,p_action,d);
    if not coalesce((reply->>'replayed')::boolean,false)
      and not exists(select 1 from public.employees where farm_id=p_farm_id and id=d->>'employeeId' and active and tags like '%E%') then
      raise exception 'Choose an active attendance employee.' using errcode='23514';
    end if;
    return reply;
  end if;

  if not (p_action in ('saveEmployee','saveManualTransaction','removeManualTransaction','saveCustomer','saveVendor')
    or (p_action in ('recordSalePayment','recordVendorPayment','recordDriverSalary') and record_id is not null)) then
    return koodu_private.mutate_with_advances(p_farm_id,p_expected_revision,p_request_id,p_action,d);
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
    if record_id is null then
      insert into public.employees(farm_id,code,name,tags,details,active)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'employee','EMP',3),v_name,v_tags,v_details,v_active)
        returning to_jsonb(employees) into saved;
    else
      update public.employees set name=v_name,tags=v_tags,details=v_details,active=v_active
        where farm_id=p_farm_id and id=record_id returning to_jsonb(employees) into saved;
    end if;
  when 'saveCustomer' then
    if record_id is null then raise exception 'Choose an existing customer.' using errcode='22023'; end if;
    select to_jsonb(c) into previous from public.customers c where farm_id=p_farm_id and id=record_id;
    if previous is null then raise exception 'This customer is no longer available.' using errcode='P0002'; end if;
    v_name := koodu_private.clean(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter a customer name within 80 characters.' using errcode='23514'; end if;
    v_contact := btrim(coalesce(d->>'contact', previous->>'contact', ''));
    if length(v_contact) > 80 then raise exception 'Keep contact details within 80 characters.' using errcode='23514'; end if;
    update public.customers set name=v_name,contact=v_contact where farm_id=p_farm_id and id=record_id returning to_jsonb(customers) into saved;
  when 'saveVendor' then
    if record_id is null then raise exception 'Choose an existing vendor.' using errcode='22023'; end if;
    select to_jsonb(v) into previous from public.vendors v where farm_id=p_farm_id and id=record_id;
    if previous is null then raise exception 'This vendor is no longer available.' using errcode='P0002'; end if;
    v_name := koodu_private.clean(d->>'name');
    if length(v_name) not between 1 and 80 then raise exception 'Enter a vendor name within 80 characters.' using errcode='23514'; end if;
    v_contact := btrim(coalesce(d->>'contact', previous->>'contact', ''));
    if length(v_contact) > 80 then raise exception 'Keep contact details within 80 characters.' using errcode='23514'; end if;
    update public.vendors set name=v_name,contact=v_contact where farm_id=p_farm_id and id=record_id returning to_jsonb(vendors) into saved;
  when 'saveManualTransaction' then
    if record_id is not null then
      select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='manual';
      if previous is null then raise exception 'This transaction is no longer available.' using errcode='P0002'; end if;
    end if;
    v_direction := d->>'direction';
    if v_direction is null or v_direction not in ('in','out') then raise exception 'Choose credit or debit.' using errcode='22023'; end if;
    v_party := nullif(d->>'partyId','');
    if v_party is null then raise exception 'Choose a person.' using errcode='23514'; end if;
    if record_id is null or v_party is distinct from previous->>'party_id' then
      if not exists(select 1 from public.employees where farm_id=p_farm_id and id=v_party and active) then
        raise exception 'Choose an active person.' using errcode='23514';
      end if;
    end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if record_id is null or v_mode is distinct from previous->>'payment_mode_id' then
      perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode);
    end if;
    v_category := nullif(d->>'categoryId','');
    if v_category is not null and (record_id is null or v_category is distinct from previous->>'category_id') then
      perform koodu_private.require_active(p_farm_id,'expense_categories',v_category);
    end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_notes := btrim(coalesce(d->>'notes', previous->>'notes', ''));
    if length(v_notes) not between 1 and 250 then raise exception 'Enter transaction text within 250 characters.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.financial_transactions(farm_id,source,direction,party_id,category_id,payment_mode_id,date,amount_paise,notes)
        values(p_farm_id,'manual',v_direction,v_party,v_category,v_mode,v_date,v_amount,v_notes)
        returning to_jsonb(financial_transactions) into saved;
    else
      update public.financial_transactions set direction=v_direction,party_id=v_party,category_id=v_category,payment_mode_id=v_mode,date=v_date,amount_paise=v_amount,notes=v_notes
        where farm_id=p_farm_id and id=record_id and source='manual' returning to_jsonb(financial_transactions) into saved;
    end if;
  when 'removeManualTransaction' then
    delete from public.financial_transactions where farm_id=p_farm_id and id=record_id and source='manual' returning to_jsonb(financial_transactions) into saved;
  when 'recordSalePayment' then
    select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='sales';
    if previous is null then raise exception 'This collection is no longer available.' using errcode='P0002'; end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if v_mode is distinct from previous->>'payment_mode_id' then perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode); end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_notes := btrim(coalesce(d->>'notes', previous->>'notes', ''));
    if length(v_notes) > 250 then raise exception 'Keep collection notes within 250 characters.' using errcode='23514'; end if;
    update public.financial_transactions set date=v_date,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
      where farm_id=p_farm_id and id=record_id and source='sales' returning to_jsonb(financial_transactions) into saved;
  when 'recordVendorPayment' then
    select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='purchases';
    if previous is null then raise exception 'This vendor payment is no longer available.' using errcode='P0002'; end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if v_mode is distinct from previous->>'payment_mode_id' then perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode); end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    if exists(select 1 from public.advance_matches m join public.cash_advances a on (a.farm_id,a.id)=(m.farm_id,m.advance_id)
      where m.farm_id=p_farm_id and m.transaction_id=record_id and v_date < a.date) then
      raise exception 'The payment cannot be dated before its linked advance.' using errcode='23514';
    end if;
    if v_amount < coalesce((select sum(m.amount_paise) from public.advance_matches m where m.farm_id=p_farm_id and m.transaction_id=record_id),0) then
      raise exception 'The payment cannot be below its advance-funded amount. Edit the advance link first.' using errcode='23514';
    end if;
    v_notes := btrim(coalesce(d->>'notes', previous->>'notes', ''));
    if length(v_notes) > 250 then raise exception 'Keep payment notes within 250 characters.' using errcode='23514'; end if;
    update public.financial_transactions set date=v_date,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
      where farm_id=p_farm_id and id=record_id and source='purchases' returning to_jsonb(financial_transactions) into saved;
  when 'recordDriverSalary' then
    select to_jsonb(t) into previous from public.financial_transactions t where farm_id=p_farm_id and id=record_id and source='salary';
    if previous is null then raise exception 'This salary payment is no longer available.' using errcode='P0002'; end if;
    v_mode := nullif(d->>'paymentModeId','');
    if v_mode is null then raise exception 'Choose a payment mode.' using errcode='23514'; end if;
    if v_mode is distinct from previous->>'payment_mode_id' then perform koodu_private.require_active(p_farm_id,'payment_modes',v_mode); end if;
    v_date := (d->>'date')::date;
    v_amount := koodu_private.hundredths(d->>'amount');
    if v_amount <= 0 then raise exception 'Enter an amount above zero.' using errcode='23514'; end if;
    v_notes := btrim(coalesce(d->>'notes', previous->>'notes', ''));
    if length(v_notes) > 250 then raise exception 'Keep payment notes within 250 characters.' using errcode='23514'; end if;
    update public.financial_transactions set date=v_date,amount_paise=v_amount,payment_mode_id=v_mode,notes=v_notes
      where farm_id=p_farm_id and id=record_id and source='salary' returning to_jsonb(financial_transactions) into saved;
  else
    raise exception 'Unknown action.' using errcode='22023';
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
