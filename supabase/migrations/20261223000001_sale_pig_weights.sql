-- Add per-pig weight breakdown and discount kg to sales.
-- Keeps existing legacy sales valid (pig_count nullable, discount_weight_hundredths = 0).
-- Payable sale total is computed from (total weight - discount kg) * price per kg.
begin;

alter table public.sales
  add column pig_count integer,
  add column pig_weights_hundredths jsonb not null default '[]'::jsonb,
  add column discount_weight_hundredths bigint not null default 0;

alter table public.sales drop column total_paise;

alter table public.sales
  add constraint sales_pig_count_check check (pig_count is null or pig_count between 1 and 500),
  add constraint sales_pig_weights_check check (
    jsonb_typeof(pig_weights_hundredths) = 'array'
    and (
      (pig_count is null and jsonb_array_length(pig_weights_hundredths) = 0)
      or (pig_count is not null and jsonb_array_length(pig_weights_hundredths) = pig_count)
    )
  ),
  add constraint sales_discount_weight_check check (
    discount_weight_hundredths >= 0
    and discount_weight_hundredths < weight_hundredths
  ),
  add column total_paise bigint generated always as (
    round((weight_hundredths - discount_weight_hundredths)::numeric * rate_paise / 100)::bigint
  ) stored;

alter table public.sales
  add constraint sales_total_paise_check check (total_paise > 0);

-- Preserve the existing dispatcher chain and override saveSale in a new wrapper.
alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_with_people;
alter function public.mutate_with_people(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_with_people(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid(); d jsonb := p_payload; membership text; revision bigint;
  receipt public.operation_receipts; saved jsonb; previous jsonb;
  record_id text := nullif(d->>'id','');
  v_customer_id text; v_date date; v_notes text;
  v_pig_count_text text; v_pig_count integer;
  v_weights_json jsonb := '[]'::jsonb; v_elem jsonb; v_elem_hundredths bigint;
  v_weight_hundredths bigint := 0; v_discount_hundredths bigint := 0;
  v_rate bigint; v_initial_amount bigint;
begin
  if p_action <> 'saveSale' then
    return koodu_private.mutate_with_people(p_farm_id,p_expected_revision,p_request_id,p_action,d);
  end if;

  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'Invalid authenticated request.' using errcode='42501';
  end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then
    raise exception 'You do not have permission to change these records.' using errcode='42501';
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
  if v_pig_count not between 1 and 500 then
    raise exception 'Enter between 1 and 500 pigs.' using errcode='23514';
  end if;

  if jsonb_typeof(d->'pigWeightsKg') is distinct from 'array' or jsonb_array_length(d->'pigWeightsKg') <> v_pig_count then
    raise exception 'Enter the weight for every pig.' using errcode='23514';
  end if;

  for v_elem in select * from jsonb_array_elements(d->'pigWeightsKg') loop
    if jsonb_typeof(v_elem) not in ('number','string') then
      raise exception 'Enter a valid weight above zero for every pig.' using errcode='22023';
    end if;
    v_elem_hundredths := koodu_private.hundredths(v_elem #>> '{}');
    if v_elem_hundredths <= 0 then
      raise exception 'Every pig weight must be above zero.' using errcode='23514';
    end if;
    v_weight_hundredths := v_weight_hundredths + v_elem_hundredths;
    if v_weight_hundredths > 9007199254740991 then
      raise exception 'These values are too large to calculate reliably.' using errcode='23514';
    end if;
    v_weights_json := v_weights_json || to_jsonb(v_elem_hundredths);
  end loop;

  v_discount_hundredths := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'discountKg','')),''),'0'));
  if v_discount_hundredths >= v_weight_hundredths then
    raise exception 'Discount kg must be less than the total weight.' using errcode='23514';
  end if;

  v_rate := koodu_private.hundredths(d->>'pricePerKg');
  if v_rate <= 0 then
    raise exception 'Enter a price above zero.' using errcode='23514';
  end if;
  if v_weight_hundredths::numeric * v_rate > 9007199254740991 then
    raise exception 'These values are too large to calculate reliably.' using errcode='23514';
  end if;

  v_customer_id := d->>'customerId';
  if v_customer_id = 'new' then
    insert into public.customers(farm_id,name,contact)
      values(p_farm_id,koodu_private.clean(d->>'customerName'),btrim(coalesce(d->>'customerContact','')))
      returning id into v_customer_id;
  end if;

  if record_id is null then
    insert into public.sales(farm_id,code,date,customer_id,pig_count,pig_weights_hundredths,weight_hundredths,discount_weight_hundredths,rate_paise,notes)
      values(p_farm_id,koodu_private.next_code(p_farm_id,'sale','SAL'),v_date,v_customer_id,v_pig_count,v_weights_json,v_weight_hundredths,v_discount_hundredths,v_rate,v_notes)
      returning to_jsonb(sales) into saved;
    v_initial_amount := koodu_private.hundredths(coalesce(nullif(btrim(coalesce(d->>'amountReceived','')),''),'0'));
    if v_initial_amount > 0 then
      perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
      insert into public.financial_transactions(farm_id,source,sale_id,date,amount_paise,payment_mode_id,notes)
        values(p_farm_id,'sales',saved->>'id',v_date,v_initial_amount,d->>'paymentModeId','Initial collection recorded with sale.');
    end if;
  else
    update public.sales
      set date=v_date,customer_id=v_customer_id,pig_count=v_pig_count,pig_weights_hundredths=v_weights_json,
        weight_hundredths=v_weight_hundredths,discount_weight_hundredths=v_discount_hundredths,rate_paise=v_rate,notes=v_notes
      where farm_id=p_farm_id and id=record_id
      returning to_jsonb(sales) into saved;
  end if;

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
