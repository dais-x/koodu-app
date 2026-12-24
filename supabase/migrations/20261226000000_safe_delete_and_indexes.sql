-- Add safe delete for unused Farm setup records and missing foreign-key indexes.
begin;

-- Missing FK indexes identified in 3NF & indexing audit (speed up joins and safe-delete checks).
create index if not exists transactions_party_idx on public.financial_transactions(farm_id, party_id);
create index if not exists transactions_payment_mode_idx on public.financial_transactions(farm_id, payment_mode_id);
create index if not exists transactions_category_idx on public.financial_transactions(farm_id, category_id);
create index if not exists cash_advances_party_idx on public.cash_advances(farm_id, party_id);
create index if not exists cash_advances_payment_mode_idx on public.cash_advances(farm_id, payment_mode_id);
create index if not exists advance_expenses_paid_to_idx on public.advance_expenses(farm_id, paid_to_id);

alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_wages_school_duty;
alter function public.mutate_wages_school_duty(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_wages_school_duty(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb;
  record_id text := nullif(d->>'id','');
  v_collection text; v_table text; v_used boolean := false;
begin
  if p_action not in ('removeMaster','removeEmployee') then
    return koodu_private.mutate_wages_school_duty(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;
  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership not in ('owner','admin') then
    raise exception 'Only farm administrators can remove reference records.' using errcode='42501';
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
  when 'removeEmployee' then
    if record_id is null then raise exception 'Choose a person to remove.' using errcode='22023'; end if;
    if not exists(select 1 from public.employees where farm_id=p_farm_id and id=record_id) then
      raise exception 'This person is no longer available.' using errcode='P0002';
    end if;
    v_used := exists(select 1 from public.attendance where farm_id=p_farm_id and employee_id=record_id)
      or exists(select 1 from public.trips where farm_id=p_farm_id and (driver_id=record_id or co_driver_id=record_id or loader_id=record_id))
      or exists(select 1 from public.financial_transactions where farm_id=p_farm_id and (driver_id=record_id or party_id=record_id))
      or exists(select 1 from public.cash_advances where farm_id=p_farm_id and party_id=record_id)
      or exists(select 1 from public.advance_expenses where farm_id=p_farm_id and paid_to_id=record_id);
    if v_used then
      raise exception 'This record is used in existing history. Deactivate it instead so past reports stay intact.' using errcode='23514';
    end if;
    update public.vehicles set driver_id=null where farm_id=p_farm_id and driver_id=record_id;
    delete from public.employees where farm_id=p_farm_id and id=record_id returning to_jsonb(employees) into saved;

  when 'removeMaster' then
    v_collection := d->>'collection';
    v_table := case v_collection
      when 'tasks' then 'tasks'
      when 'payments' then 'payment_modes'
      when 'expenses' then 'expense_categories'
      when 'vehicles' then 'vehicles'
    end;
    if v_table is null then raise exception 'Unknown reference list.' using errcode='22023'; end if;
    if record_id is null then raise exception 'Choose a record to remove.' using errcode='22023'; end if;
    if v_collection = 'tasks' then
      v_used := exists(select 1 from public.attendance where farm_id=p_farm_id and task_id=record_id);
    elsif v_collection = 'payments' then
      v_used := exists(select 1 from public.financial_transactions where farm_id=p_farm_id and payment_mode_id=record_id)
        or exists(select 1 from public.cash_advances where farm_id=p_farm_id and payment_mode_id=record_id);
    elsif v_collection = 'expenses' then
      v_used := exists(select 1 from public.purchases where farm_id=p_farm_id and category_id=record_id)
        or exists(select 1 from public.financial_transactions where farm_id=p_farm_id and category_id=record_id)
        or exists(select 1 from public.advance_expenses where farm_id=p_farm_id and category_id=record_id);
    elsif v_collection = 'vehicles' then
      v_used := exists(select 1 from public.trips where farm_id=p_farm_id and vehicle_id=record_id);
    end if;
    if v_used then
      raise exception 'This record is used in existing history. Deactivate it instead so past reports stay intact.' using errcode='23514';
    end if;
    execute format('delete from public.%I where farm_id=$1 and id=$2 returning to_jsonb(%I)', v_table, v_table)
      into saved using p_farm_id, record_id;
  end case;

  if saved is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
  update public.farms f set revision=f.revision+1 where f.id=p_farm_id;
  insert into public.operation_receipts(farm_id,request_id,actor_id,action,payload,result)
    values(p_farm_id,p_request_id,u,p_action,d,jsonb_build_object('ok',true,'record',saved));
  return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',jsonb_build_object('ok',true,'record',saved),'replayed',false);
end $$;

revoke all on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) to authenticated;
commit;
