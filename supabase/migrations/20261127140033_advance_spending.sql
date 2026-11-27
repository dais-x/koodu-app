-- Record an advance first, then record spending directly or use it in a supplier payment.
begin;
create table public.advance_expenses (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  advance_id text not null,
  date date not null,
  description text not null check(length(btrim(description)) between 1 and 120),
  paid_to text not null default '' check(length(paid_to)<=80),
  category_id text,
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  notes text not null default '' check(length(notes)<=500),
  created_at timestamptz not null default now(), primary key(farm_id,id),
  foreign key(farm_id,advance_id) references public.cash_advances(farm_id,id) on delete cascade,
  foreign key(farm_id,category_id) references public.expense_categories(farm_id,id)
);
create index advance_expenses_advance_idx on public.advance_expenses(farm_id,advance_id);
create index advance_expenses_category_idx on public.advance_expenses(farm_id,category_id);
create index advance_expenses_date_idx on public.advance_expenses(farm_id,date desc);
alter table public.advance_expenses enable row level security;
create policy member_read on public.advance_expenses for select to authenticated using(koodu_private.is_member(farm_id));
revoke all on public.advance_expenses from public,anon,authenticated;
grant select on public.advance_expenses to authenticated;

create or replace function public.koodu_snapshot(p_farm_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare output jsonb; rows jsonb; t text; begin
  if not koodu_private.is_member(p_farm_id) then raise exception 'You do not have access to this farm.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(p_farm_id::text,0));
  select jsonb_build_object('farm',to_jsonb(f),'role',(select role from public.farm_members where farm_id=p_farm_id and user_id=auth.uid())) into output from public.farms f where f.id=p_farm_id;
  foreach t in array array['tasks','payment_modes','expense_categories','drivers','vehicles','employees','attendance','customers','sales','trips','vendors','purchases','financial_transactions','cash_advances','advance_matches','advance_expenses'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by created_at,id),''[]''::jsonb) from public.%I r where farm_id=$1',t) into rows using p_farm_id;
    output := output||jsonb_build_object(t,rows);
  end loop;
  return output;
end $$;

create or replace function koodu_private.allocations(f uuid,exclude_id text default '')
returns table(match_id text,advance_id text,transaction_id text,applied_paise bigint)
language plpgsql set search_path='' as $$
declare r record; used_a jsonb; used_t jsonb := '{}'; applied bigint; begin
  select coalesce(jsonb_object_agg(s.advance_id,s.amount),'{}'::jsonb) into used_a
    from (select e.advance_id,sum(e.amount_paise) as amount from public.advance_expenses e where e.farm_id=f group by e.advance_id) s;
  for r in
    select m.id,m.advance_id,m.transaction_id,m.amount_paise,a.amount_paise as advance_amount,a.direction,a.date as advance_date,
      t.amount_paise as expense_amount,t.source,t.date as expense_date
    from public.advance_matches m left join public.cash_advances a on (a.farm_id,a.id)=(m.farm_id,m.advance_id)
      left join public.financial_transactions t on (t.farm_id,t.id)=(m.farm_id,m.transaction_id)
    where m.farm_id=f and m.id<>exclude_id order by m.created_at,m.id
  loop
    applied := 0;
    if r.direction='out' and r.source in ('purchases','fleet','salary') and r.expense_date>=r.advance_date then
      applied := greatest(0,least(r.amount_paise,r.advance_amount-coalesce((used_a->>r.advance_id)::bigint,0),r.expense_amount-coalesce((used_t->>r.transaction_id)::bigint,0)));
    end if;
    used_a := used_a||jsonb_build_object(r.advance_id,coalesce((used_a->>r.advance_id)::bigint,0)+applied);
    if r.transaction_id is not null then used_t := used_t||jsonb_build_object(r.transaction_id,coalesce((used_t->>r.transaction_id)::bigint,0)+applied); end if;
    match_id:=r.id; advance_id:=r.advance_id; transaction_id:=r.transaction_id; applied_paise:=applied; return next;
  end loop;
end $$;

create function koodu_private.check_advance_expenses(f uuid) returns void language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.advance_expenses e join public.cash_advances a on (a.farm_id,a.id)=(e.farm_id,e.advance_id)
    where e.farm_id=f and (a.direction<>'out' or e.date<a.date)) then
    raise exception 'Spending must use an advance given on or before the expense date.' using errcode='23514';
  end if;
  if exists(select 1 from public.cash_advances a join public.advance_expenses e on (e.farm_id,e.advance_id)=(a.farm_id,a.id)
    where a.farm_id=f group by a.id,a.amount_paise having sum(e.amount_paise)>a.amount_paise) then
    raise exception 'Spending cannot exceed the advance balance.' using errcode='23514';
  end if;
end $$;

-- Keep established module mutations private and add a public atomic dispatcher.
alter function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) rename to mutate_core;
alter function public.mutate_core(uuid,bigint,uuid,text,jsonb) set schema koodu_private;
revoke all on function koodu_private.mutate_core(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid(); d jsonb:=p_payload; membership text; revision bigint;
  saved jsonb; reply jsonb; previous public.advance_expenses; a public.cash_advances;
  receipt public.operation_receipts; payment public.financial_transactions;
  record_id text:=nullif(d->>'id',''); aid text:=nullif(d->>'advanceId',''); category text:=nullif(d->>'categoryId','');
  used_direct bigint; used_links bigint; available bigint; amount bigint;
begin
  if p_action not in ('saveAdvanceExpense','removeAdvanceExpense') then
    if p_action not in ('savePurchase','recordVendorPayment') then aid:=null; end if;
    if aid is not null and p_action='savePurchase' and record_id is not null then
      raise exception 'Choose advance funding when recording a new supplier payment.' using errcode='22023';
    end if;
    reply:=koodu_private.mutate_core(p_farm_id,p_expected_revision,p_request_id,p_action,d);
    if (reply->>'replayed')::boolean then return reply; end if;
    if aid is not null then
      select * into a from public.cash_advances where farm_id=p_farm_id and id=aid and direction='out';
      if not found then raise exception 'Choose an available advance.' using errcode='23514'; end if;
      if p_action='recordVendorPayment' then
        select * into payment from public.financial_transactions where farm_id=p_farm_id and id=reply->'result'->'record'->>'id' and source='purchases';
      else
        select * into payment from public.financial_transactions where farm_id=p_farm_id and purchase_id=reply->'result'->'record'->>'id' and source='purchases' order by created_at,id limit 1;
      end if;
      if payment.id is null or payment.date<a.date then raise exception 'Enter a supplier payment dated on or after this advance.' using errcode='23514'; end if;
      select coalesce(sum(e.amount_paise),0) into used_direct from public.advance_expenses e where e.farm_id=p_farm_id and e.advance_id=aid;
      select coalesce(sum(x.applied_paise),0) into used_links from koodu_private.allocations(p_farm_id) x where x.advance_id=aid;
      available:=a.amount_paise-used_direct-used_links;
      amount:=case when nullif(d->>'advanceAmount','') is null then least(available,payment.amount_paise) else koodu_private.hundredths(d->>'advanceAmount') end;
      if amount<=0 or amount>available or amount>payment.amount_paise then raise exception 'The amount from this advance exceeds its balance or the payment amount.' using errcode='23514'; end if;
      insert into public.advance_matches(farm_id,advance_id,transaction_id,transaction_ref,amount_paise)
        values(p_farm_id,aid,payment.id,'purchases:'||payment.id,amount);
    end if;
    perform koodu_private.check_advance_expenses(p_farm_id);
    if p_action='saveCashAdvance' and exists(select 1 from public.cash_advances ca where ca.farm_id=p_farm_id and ca.id=record_id and ca.amount_paise<
      (select coalesce(sum(e.amount_paise),0) from public.advance_expenses e where e.farm_id=p_farm_id and e.advance_id=record_id)+
      (select coalesce(sum(m.amount_paise),0) from public.advance_matches m where m.farm_id=p_farm_id and m.advance_id=record_id)) then
      raise exception 'The advance cannot be reduced below its recorded spending. Edit the spending first.' using errcode='23514';
    end if;
    return jsonb_set(reply,'{state}',public.koodu_snapshot(p_farm_id));
  end if;

  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then raise exception 'Sign in before changing records.' using errcode='42501'; end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then raise exception 'You do not have permission to record spending.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_farm_id::text,0));
  select * into receipt from public.operation_receipts where farm_id=p_farm_id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from u or receipt.action<>p_action or receipt.payload<>d then raise exception 'This request identifier has already been used.' using errcode='22023'; end if;
    return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',receipt.result,'replayed',true);
  end if;
  select ca.revision into revision from public.farms ca where ca.id=p_farm_id for update;
  if revision is distinct from p_expected_revision then raise exception 'Records changed. Refresh before saving.' using errcode='40001'; end if;
  if p_action='removeAdvanceExpense' then
    delete from public.advance_expenses where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_expenses) into saved;
    if saved is null then raise exception 'This expense is no longer available.' using errcode='P0002'; end if;
  else
    if record_id is not null then
      select * into previous from public.advance_expenses where farm_id=p_farm_id and id=record_id;
      if previous.id is null or previous.advance_id is distinct from aid then raise exception 'This expense is no longer available.' using errcode='P0002'; end if;
    end if;
    select * into a from public.cash_advances where farm_id=p_farm_id and id=aid and direction='out';
    if not found then raise exception 'Choose an outgoing advance.' using errcode='23514'; end if;
    select coalesce(sum(e.amount_paise),0) into used_direct from public.advance_expenses e where e.farm_id=p_farm_id and e.advance_id=aid and e.id<>coalesce(record_id,'');
    select coalesce(sum(x.applied_paise),0) into used_links from koodu_private.allocations(p_farm_id) x where x.advance_id=aid;
    amount:=koodu_private.hundredths(d->>'amount');
    if amount>a.amount_paise-used_direct-used_links then raise exception 'This expense exceeds the available advance balance.' using errcode='23514'; end if;
    if category is not null and category is distinct from previous.category_id then perform koodu_private.require_active(p_farm_id,'expense_categories',category); end if;
    if record_id is null then
      insert into public.advance_expenses(farm_id,advance_id,date,description,paid_to,category_id,amount_paise,notes)
        values(p_farm_id,aid,(d->>'date')::date,btrim(d->>'description'),btrim(coalesce(d->>'paidTo','')),category,amount,btrim(coalesce(d->>'notes',''))) returning to_jsonb(advance_expenses) into saved;
    else
      update public.advance_expenses set date=(d->>'date')::date,description=btrim(d->>'description'),paid_to=btrim(coalesce(d->>'paidTo','')),category_id=category,amount_paise=amount,notes=btrim(coalesce(d->>'notes',''))
        where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_expenses) into saved;
    end if;
    perform koodu_private.check_advance_expenses(p_farm_id);
  end if;
  update public.farms set revision=farms.revision+1 where id=p_farm_id;
  insert into public.operation_receipts(farm_id,request_id,actor_id,action,payload,result) values(p_farm_id,p_request_id,u,p_action,d,jsonb_build_object('ok',true,'record',saved));
  return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',jsonb_build_object('ok',true,'record',saved),'replayed',false);
end $$;
revoke all on function koodu_private.check_advance_expenses(uuid) from public,anon,authenticated;
revoke all on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.koodu_mutate(uuid,bigint,uuid,text,jsonb) to authenticated;
commit;
