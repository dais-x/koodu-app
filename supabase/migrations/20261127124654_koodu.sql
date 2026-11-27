-- Koodu: normalized records, membership-based access and atomic/idempotent writes.
-- No sample people, sales, purchases, attendance or payments are inserted here.
begin;

create schema if not exists koodu_private;
revoke all on schema koodu_private from public;
grant usage on schema koodu_private to authenticated;

create table public.farms (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Koodu' check (length(btrim(name)) between 1 and 80),
  owner_id uuid not null references auth.users(id),
  revision bigint not null default 0 check (revision >= 0),
  created_at timestamptz not null default now()
);
create table public.farm_members (
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','staff','viewer')),
  created_at timestamptz not null default now(),
  primary key (farm_id,user_id)
);
create index farm_members_user_idx on public.farm_members(user_id,farm_id);

create table public.tasks (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  name text not null check (length(btrim(name)) between 1 and 60),
  description text not null default '' check (length(description) <= 120),
  active boolean not null default true,
  created_at timestamptz not null default now(), primary key(farm_id,id)
);
create table public.payment_modes (like public.tasks including defaults including constraints);
alter table public.payment_modes add primary key(farm_id,id), add foreign key(farm_id) references public.farms(id) on delete cascade;
create table public.expense_categories (like public.tasks including defaults including constraints);
alter table public.expense_categories add primary key(farm_id,id), add foreign key(farm_id) references public.farms(id) on delete cascade;
create table public.drivers (like public.tasks including defaults including constraints);
alter table public.drivers add primary key(farm_id,id), add foreign key(farm_id) references public.farms(id) on delete cascade;

create table public.vehicles (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  registration text not null check (registration ~ '^[A-Z0-9 -]{5,20}$'),
  name text not null default '' check(length(name) <= 60),
  driver_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(), primary key(farm_id,id),
  foreign key(farm_id,driver_id) references public.drivers(farm_id,id)
);
create unique index vehicles_registration_unique on public.vehicles(farm_id,(regexp_replace(registration,'[^A-Z0-9]','','g')));
create table public.employees (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null,
  name text not null check(length(btrim(name)) between 1 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,code)
);
create table public.attendance (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  date date not null, employee_id text not null, task_id text not null,
  notes text not null default '' check(length(notes) <= 500),
  created_at timestamptz not null default now(), primary key(farm_id,id),
  unique(farm_id,date,employee_id),
  foreign key(farm_id,employee_id) references public.employees(farm_id,id),
  foreign key(farm_id,task_id) references public.tasks(farm_id,id)
);
create table public.customers (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  name text not null check(length(btrim(name)) between 1 and 80),
  contact text not null default '' check(length(contact) <= 80),
  created_at timestamptz not null default now(), primary key(farm_id,id)
);
create table public.vendors (like public.customers including defaults including constraints);
alter table public.vendors add primary key(farm_id,id), add foreign key(farm_id) references public.farms(id) on delete cascade;

create table public.sales (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null, date date not null, customer_id text not null,
  weight_hundredths bigint not null check(weight_hundredths > 0),
  rate_paise bigint not null check(rate_paise > 0),
  total_paise bigint generated always as (round(weight_hundredths::numeric*rate_paise/100)::bigint) stored,
  notes text not null default '' check(length(notes) <= 500),
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,code),
  check(weight_hundredths::numeric*rate_paise <= 9007199254740991), check(total_paise > 0),
  foreign key(farm_id,customer_id) references public.customers(farm_id,id)
);
create table public.trips (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null, date date not null, vehicle_id text not null, driver_id text not null,
  destination text not null check(length(btrim(destination)) between 1 and 120),
  salary_paise bigint check(salary_paise between 0 and 9007199254740991),
  notes text not null default '' check(length(notes) <= 500),
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,code),
  foreign key(farm_id,vehicle_id) references public.vehicles(farm_id,id),
  foreign key(farm_id,driver_id) references public.drivers(farm_id,id)
);
create table public.purchases (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null, date date not null,
  kind text not null check(kind in ('feed','supplies','operating')),
  item text not null check(length(btrim(item)) between 1 and 100),
  vendor_id text not null, category_id text,
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  recurring boolean not null default false,
  reference text not null default '' check(length(reference) <= 80),
  notes text not null default '' check(length(notes) <= 500),
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,code),
  check((kind='operating' and category_id is not null) or (kind<>'operating' and category_id is null and not recurring)),
  foreign key(farm_id,vendor_id) references public.vendors(farm_id,id),
  foreign key(farm_id,category_id) references public.expense_categories(farm_id,id)
);

-- One actual cash event per receipt/payment/expense; report totals are derived from these records.
create table public.financial_transactions (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  source text not null check(source in ('sales','purchases','fleet','salary')),
  sale_id text, purchase_id text, trip_id text, driver_id text,
  expense_kind text check(expense_kind in ('fuel','food','tolls','other')),
  category_id text, payment_mode_id text,
  date date not null, amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  notes text not null default '' check(length(notes) <= 250),
  created_at timestamptz not null default now(), primary key(farm_id,id),
  check(
    (source='sales' and sale_id is not null and purchase_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='purchases' and purchase_id is not null and sale_id is null and trip_id is null and driver_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='salary' and driver_id is not null and sale_id is null and purchase_id is null and trip_id is null and expense_kind is null and category_id is null and payment_mode_id is not null)
    or (source='fleet' and trip_id is not null and sale_id is null and purchase_id is null and driver_id is null and expense_kind is not null and category_id is not null and payment_mode_id is null)
  ),
  check(source<>'fleet' or length(notes)<=120),
  foreign key(farm_id,sale_id) references public.sales(farm_id,id),
  foreign key(farm_id,purchase_id) references public.purchases(farm_id,id),
  foreign key(farm_id,trip_id) references public.trips(farm_id,id) on delete cascade,
  foreign key(farm_id,driver_id) references public.drivers(farm_id,id),
  foreign key(farm_id,category_id) references public.expense_categories(farm_id,id),
  foreign key(farm_id,payment_mode_id) references public.payment_modes(farm_id,id)
);
create unique index trip_expense_kind_unique on public.financial_transactions(farm_id,trip_id,expense_kind) where source='fleet';
create index sales_receipts_idx on public.financial_transactions(farm_id,sale_id);
create index vendor_payments_idx on public.financial_transactions(farm_id,purchase_id);
create index driver_payments_idx on public.financial_transactions(farm_id,driver_id);
create table public.cash_advances (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null, date date not null, direction text not null check(direction in ('in','out')),
  party_name text not null check(length(btrim(party_name)) between 1 and 80),
  purpose text not null check(length(btrim(purpose)) between 1 and 120),
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  payment_mode_id text not null, notes text not null default '' check(length(notes) <= 500),
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,code),
  foreign key(farm_id,payment_mode_id) references public.payment_modes(farm_id,id)
);
create table public.advance_matches (
  farm_id uuid not null references public.farms(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  advance_id text not null, transaction_id text, transaction_ref text not null,
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  created_at timestamptz not null default now(), primary key(farm_id,id), unique(farm_id,advance_id,transaction_ref),
  foreign key(farm_id,advance_id) references public.cash_advances(farm_id,id) on delete cascade,
  -- Retain the reference for the existing stale-match review UI when an expense is removed.
  foreign key(farm_id,transaction_id) references public.financial_transactions(farm_id,id) on delete set null (transaction_id)
);
create table public.operation_receipts (
  farm_id uuid not null references public.farms(id) on delete cascade,
  request_id uuid not null, actor_id uuid references auth.users(id) on delete set null,
  action text not null, payload jsonb not null, result jsonb not null,
  created_at timestamptz not null default now(), primary key(farm_id,request_id)
);
create table koodu_private.code_counters (
  farm_id uuid not null references public.farms(id) on delete cascade,
  kind text not null, last_number bigint not null, primary key(farm_id,kind)
);

-- Cover foreign-key checks as well as per-farm reads as records grow.
create index farms_owner_idx on public.farms(owner_id);
create index vehicles_driver_idx on public.vehicles(farm_id,driver_id);
create index attendance_employee_idx on public.attendance(farm_id,employee_id);
create index attendance_task_idx on public.attendance(farm_id,task_id);
create index sales_customer_idx on public.sales(farm_id,customer_id);
create index trips_vehicle_idx on public.trips(farm_id,vehicle_id);
create index trips_driver_idx on public.trips(farm_id,driver_id);
create index purchases_vendor_idx on public.purchases(farm_id,vendor_id);
create index purchases_category_idx on public.purchases(farm_id,category_id);
create index transactions_trip_idx on public.financial_transactions(farm_id,trip_id);
create index transactions_category_idx on public.financial_transactions(farm_id,category_id);
create index transactions_payment_idx on public.financial_transactions(farm_id,payment_mode_id);
create index advances_payment_idx on public.cash_advances(farm_id,payment_mode_id);
create index matches_transaction_idx on public.advance_matches(farm_id,transaction_id);
create index receipts_actor_idx on public.operation_receipts(actor_id);

do $$ declare t text; begin
  foreach t in array array['tasks','payment_modes','expense_categories','drivers','customers','vendors'] loop
    execute format('create unique index %I on public.%I(farm_id,lower(regexp_replace(btrim(name),''\s+'','' '',''g'')))',t||'_name_unique',t);
  end loop;
  foreach t in array array['attendance','sales','trips','purchases','financial_transactions','cash_advances'] loop
    execute format('create index %I on public.%I(farm_id,date desc)',t||'_date_idx',t);
  end loop;
end $$;

create function koodu_private.is_member(f uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.farm_members where farm_id=f and user_id=(select auth.uid()));
$$;
revoke all on function koodu_private.is_member(uuid) from public,anon;
grant execute on function koodu_private.is_member(uuid) to authenticated;

alter table public.farms enable row level security;
create policy farm_read on public.farms for select to authenticated using(koodu_private.is_member(id));
alter table public.farm_members enable row level security;
create policy members_read on public.farm_members for select to authenticated using(koodu_private.is_member(farm_id));
do $$ declare t text; begin
  foreach t in array array['tasks','payment_modes','expense_categories','drivers','vehicles','employees','attendance','customers','sales','trips','vendors','purchases','financial_transactions','cash_advances','advance_matches','operation_receipts'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy member_read on public.%I for select to authenticated using(koodu_private.is_member(farm_id))',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
  end loop;
end $$;
revoke all on public.farms,public.farm_members from anon,authenticated;
grant select on public.farms,public.farm_members to authenticated;

create function koodu_private.clean(value text) returns text language sql immutable set search_path='' as $$
  select regexp_replace(btrim(coalesce(value,'')),'\s+',' ','g');
$$;
create function koodu_private.hundredths(value text) returns bigint language plpgsql immutable set search_path='' as $$
declare n numeric; begin
  if value is null or value='' then raise exception 'Enter an amount.' using errcode='22023'; end if;
  n := value::numeric;
  if n < 0 or n <> round(n,2) or n*100 > 9007199254740991 or n::text in ('NaN','Infinity','-Infinity') then
    raise exception 'Use a non-negative amount with up to two decimal places.' using errcode='22023';
  end if;
  return (n*100)::bigint;
end $$;
create function koodu_private.next_code(f uuid,p_kind text,p_prefix text,p_width integer default 4) returns text language plpgsql set search_path='' as $$
declare n bigint; begin
  insert into koodu_private.code_counters(farm_id,kind,last_number) values(f,p_kind,1)
    on conflict(farm_id,kind) do update set last_number=koodu_private.code_counters.last_number+1 returning last_number into n;
  return p_prefix||'-'||repeat('0',greatest(0,p_width-length(n::text)))||n::text;
end $$;
create function koodu_private.require_active(f uuid,table_name text,record_id text) returns void language plpgsql set search_path='' as $$
declare present boolean; begin
  if table_name not in ('tasks','payment_modes','expense_categories','drivers','vehicles','employees') then raise exception 'Invalid reference type.'; end if;
  execute format('select exists(select 1 from public.%I where farm_id=$1 and id=$2 and active)',table_name) into present using f,record_id;
  if not present then raise exception 'Choose an active % record.',replace(table_name,'_',' ') using errcode='23514'; end if;
end $$;

create function public.koodu_bootstrap() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); f uuid; begin
  if u is null then raise exception 'Sign in first.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,1));
  select farm_id into f from public.farm_members where user_id=u order by created_at,farm_id limit 1;
  if f is not null then return f; end if;
  insert into public.farms(owner_id) values(u) returning id into f;
  insert into public.farm_members(farm_id,user_id,role) values(f,u,'owner');
  insert into public.tasks(farm_id,id,name) values (f,'task-farming','Farming'),(f,'task-welding','Welding'),(f,'task-plumbing','Plumbing'),(f,'task-masonry','Masonry');
  insert into public.payment_modes(farm_id,id,name) values (f,'pay-cash','Cash'),(f,'pay-gpay','GPay');
  insert into public.expense_categories(farm_id,id,name) values (f,'expense-fuel','Fuel'),(f,'expense-food','Driver Food'),(f,'expense-tolls','Tolls'),(f,'expense-rent','Rent'),(f,'expense-other','Other');
  return f;
end $$;

create function public.koodu_snapshot(p_farm_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare output jsonb; rows jsonb; t text; begin
  if not koodu_private.is_member(p_farm_id) then raise exception 'You do not have access to this farm.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(p_farm_id::text,0));
  select jsonb_build_object('farm',to_jsonb(f),'role',(select role from public.farm_members where farm_id=p_farm_id and user_id=auth.uid())) into output from public.farms f where f.id=p_farm_id;
  foreach t in array array['tasks','payment_modes','expense_categories','drivers','vehicles','employees','attendance','customers','sales','trips','vendors','purchases','financial_transactions','cash_advances','advance_matches'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by created_at,id),''[]''::jsonb) from public.%I r where farm_id=$1',t) into rows using p_farm_id;
    output := output||jsonb_build_object(t,rows);
  end loop;
  return output;
end $$;

-- Keep the existing report behavior: changed/deleted source expenses are reviewable,
-- and only the available valid amount counts as advance funding.
create function koodu_private.allocations(f uuid,exclude_id text default '')
returns table(match_id text,advance_id text,transaction_id text,applied_paise bigint)
language plpgsql set search_path='' as $$
declare r record; used_a jsonb := '{}'; used_t jsonb := '{}'; applied bigint; begin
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

create function koodu_private.assert_finances(f uuid) returns void language plpgsql set search_path='' as $$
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
  if exists(select 1 from public.vehicles v join public.drivers d on (d.farm_id,d.id)=(v.farm_id,v.driver_id) where v.farm_id=f and v.active and not d.active) then
    raise exception 'Reassign active vehicles before deactivating this driver.' using errcode='23514';
  end if;
end $$;

create function public.koodu_mutate(p_farm_id uuid,p_expected_revision bigint,p_request_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid(); membership text; current_revision bigint; receipt public.operation_receipts;
  d jsonb := p_payload; record_id text := nullif(p_payload->>'id',''); saved jsonb; previous jsonb;
  table_name text; reference_id text; mode_id text; v_customer_id text; v_vendor_id text; amount bigint; initial_amount bigint;
  expense record; kind_key text; category_key text; transaction_key text; used_a bigint; used_t bigint; created_id text;
begin
  if u is null or p_request_id is null or jsonb_typeof(d) is distinct from 'object' then raise exception 'Invalid authenticated request.' using errcode='42501'; end if;
  select role into membership from public.farm_members where farm_id=p_farm_id and user_id=u;
  if membership is null or membership='viewer' then raise exception 'You do not have permission to change these records.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_farm_id::text,0));
  select * into receipt from public.operation_receipts where farm_id=p_farm_id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from u or receipt.action<>p_action or receipt.payload<>d then raise exception 'This request identifier has already been used.' using errcode='22023'; end if;
    return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',receipt.result,'replayed',true);
  end if;
  select revision into current_revision from public.farms where id=p_farm_id for update;
  if current_revision is distinct from p_expected_revision then raise exception 'Records changed on another device. Close this form and refresh your data.' using errcode='40001'; end if;
  if p_action in ('saveMaster','toggleMaster','saveEmployee') and membership not in ('owner','admin') then raise exception 'Only farm administrators can change reference records.' using errcode='42501'; end if;

  case p_action
  when 'saveMaster' then
    table_name := case d->>'collection' when 'tasks' then 'tasks' when 'payments' then 'payment_modes' when 'expenses' then 'expense_categories' when 'drivers' then 'drivers' when 'vehicles' then 'vehicles' end;
    if table_name is null then raise exception 'Unknown reference list.' using errcode='22023'; end if;
    if record_id is not null then
      execute format('select to_jsonb(r) from public.%I r where farm_id=$1 and id=$2',table_name) into previous using p_farm_id,record_id;
      if previous is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
    end if;
    if table_name='vehicles' then
      reference_id := nullif(d->>'driverId','');
      if reference_id is not null and reference_id is distinct from previous->>'driver_id' then perform koodu_private.require_active(p_farm_id,'drivers',reference_id); end if;
      if record_id is null then
        insert into public.vehicles(farm_id,registration,name,driver_id) values(p_farm_id,upper(koodu_private.clean(d->>'registration')),koodu_private.clean(d->>'name'),reference_id) returning to_jsonb(vehicles) into saved;
      else
        update public.vehicles set registration=upper(koodu_private.clean(d->>'registration')),name=koodu_private.clean(d->>'name'),driver_id=reference_id where farm_id=p_farm_id and id=record_id returning to_jsonb(vehicles) into saved;
      end if;
    elsif record_id is null then
      execute format('insert into public.%I(farm_id,name,description) values($1,$2,$3) returning to_jsonb(%I)',table_name,table_name)
        into saved using p_farm_id,koodu_private.clean(d->>'name'),btrim(coalesce(d->>'description',''));
    else
      execute format('update public.%I set name=$3,description=$4 where farm_id=$1 and id=$2 returning to_jsonb(%I)',table_name,table_name)
        into saved using p_farm_id,record_id,koodu_private.clean(d->>'name'),btrim(coalesce(d->>'description',''));
    end if;
  when 'toggleMaster' then
    table_name := case d->>'collection' when 'tasks' then 'tasks' when 'payments' then 'payment_modes' when 'expenses' then 'expense_categories' when 'drivers' then 'drivers' when 'vehicles' then 'vehicles' end;
    if table_name is null then raise exception 'Unknown reference list.' using errcode='22023'; end if;
    execute format('update public.%I set active=not active where farm_id=$1 and id=$2 returning to_jsonb(%I)',table_name,table_name) into saved using p_farm_id,record_id;
  when 'saveEmployee' then
    if record_id is null then
      insert into public.employees(farm_id,code,name) values(p_farm_id,koodu_private.next_code(p_farm_id,'employee','EMP',3),koodu_private.clean(d->>'name')) returning to_jsonb(employees) into saved;
    else
      update public.employees set name=koodu_private.clean(d->>'name') where farm_id=p_farm_id and id=record_id returning to_jsonb(employees) into saved;
    end if;
  when 'saveAttendance' then
    if record_id is not null then select to_jsonb(a) into previous from public.attendance a where farm_id=p_farm_id and id=record_id; if previous is null then raise exception 'This check-in is no longer available.' using errcode='P0002'; end if; end if;
    perform koodu_private.require_active(p_farm_id,'employees',d->>'employeeId');
    if (d->>'taskId') is distinct from previous->>'task_id' then perform koodu_private.require_active(p_farm_id,'tasks',d->>'taskId'); end if;
    if record_id is null then
      insert into public.attendance(farm_id,date,employee_id,task_id,notes) values(p_farm_id,(d->>'date')::date,d->>'employeeId',d->>'taskId',btrim(coalesce(d->>'notes',''))) returning to_jsonb(attendance) into saved;
    else
      if (d->>'date')::date is distinct from (previous->>'date')::date or d->>'employeeId' is distinct from previous->>'employee_id' then raise exception 'The attendance employee and date cannot be changed.' using errcode='23514'; end if;
      update public.attendance set task_id=d->>'taskId',notes=btrim(coalesce(d->>'notes','')) where farm_id=p_farm_id and id=record_id returning to_jsonb(attendance) into saved;
    end if;
  when 'removeAttendance' then delete from public.attendance where farm_id=p_farm_id and id=record_id returning to_jsonb(attendance) into saved;
  when 'saveSale' then
    if record_id is not null then select to_jsonb(s) into previous from public.sales s where farm_id=p_farm_id and id=record_id; if previous is null then raise exception 'This sale is no longer available.' using errcode='P0002'; end if; end if;
    v_customer_id:=d->>'customerId';
    if v_customer_id='new' then
      insert into public.customers(farm_id,name,contact) values(p_farm_id,koodu_private.clean(d->>'customerName'),btrim(coalesce(d->>'customerContact',''))) returning id into v_customer_id;
    end if;
    if record_id is null then
      insert into public.sales(farm_id,code,date,customer_id,weight_hundredths,rate_paise,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'sale','SAL'),(d->>'date')::date,v_customer_id,koodu_private.hundredths(d->>'weightKg'),koodu_private.hundredths(d->>'pricePerKg'),btrim(coalesce(d->>'notes',''))) returning to_jsonb(sales) into saved;
      initial_amount:=koodu_private.hundredths(coalesce(nullif(d->>'amountReceived',''),'0'));
      if initial_amount>0 then
        perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
        insert into public.financial_transactions(farm_id,source,sale_id,date,amount_paise,payment_mode_id,notes) values(p_farm_id,'sales',saved->>'id',(d->>'date')::date,initial_amount,d->>'paymentModeId','Initial collection recorded with sale.');
      end if;
    else
      update public.sales set date=(d->>'date')::date,customer_id=v_customer_id,weight_hundredths=koodu_private.hundredths(d->>'weightKg'),rate_paise=koodu_private.hundredths(d->>'pricePerKg'),notes=btrim(coalesce(d->>'notes','')) where farm_id=p_farm_id and id=record_id returning to_jsonb(sales) into saved;
    end if;
  when 'recordSalePayment' then
    perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
    insert into public.financial_transactions(farm_id,source,sale_id,date,amount_paise,payment_mode_id,notes) values(p_farm_id,'sales',d->>'saleId',(d->>'date')::date,koodu_private.hundredths(d->>'amount'),d->>'paymentModeId',btrim(coalesce(d->>'notes',''))) returning to_jsonb(financial_transactions) into saved;
  when 'removeSalePayment' then delete from public.financial_transactions where farm_id=p_farm_id and id=record_id and source='sales' returning to_jsonb(financial_transactions) into saved;
  when 'savePurchase' then
    if record_id is not null then select to_jsonb(p) into previous from public.purchases p where farm_id=p_farm_id and id=record_id; if previous is null then raise exception 'This purchase is no longer available.' using errcode='P0002'; end if; end if;
    v_vendor_id:=d->>'vendorId';
    if v_vendor_id='new' then insert into public.vendors(farm_id,name,contact) values(p_farm_id,koodu_private.clean(d->>'vendorName'),btrim(coalesce(d->>'vendorContact',''))) returning id into v_vendor_id; end if;
    reference_id:=case when d->>'kind'='operating' then nullif(d->>'categoryId','') end;
    if d->>'kind'='operating' and reference_id is distinct from previous->>'category_id' then perform koodu_private.require_active(p_farm_id,'expense_categories',reference_id); end if;
    if record_id is null then
      insert into public.purchases(farm_id,code,date,kind,item,vendor_id,category_id,amount_paise,recurring,reference,notes)
        values(p_farm_id,koodu_private.next_code(p_farm_id,'purchase','PUR'),(d->>'date')::date,d->>'kind',btrim(d->>'item'),v_vendor_id,reference_id,koodu_private.hundredths(d->>'amount'),coalesce((d->>'recurring')::boolean,false) and d->>'kind'='operating',btrim(coalesce(d->>'reference','')),btrim(coalesce(d->>'notes',''))) returning to_jsonb(purchases) into saved;
      initial_amount:=koodu_private.hundredths(coalesce(nullif(d->>'amountPaid',''),'0'));
      if initial_amount>0 then
        perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
        insert into public.financial_transactions(farm_id,source,purchase_id,date,amount_paise,payment_mode_id,notes) values(p_farm_id,'purchases',saved->>'id',(d->>'date')::date,initial_amount,d->>'paymentModeId','Initial payment recorded with entry.');
      end if;
    else
      update public.purchases set date=(d->>'date')::date,kind=d->>'kind',item=btrim(d->>'item'),vendor_id=v_vendor_id,category_id=reference_id,amount_paise=koodu_private.hundredths(d->>'amount'),recurring=coalesce((d->>'recurring')::boolean,false) and d->>'kind'='operating',reference=btrim(coalesce(d->>'reference','')),notes=btrim(coalesce(d->>'notes','')) where farm_id=p_farm_id and id=record_id returning to_jsonb(purchases) into saved;
    end if;
  when 'recordVendorPayment' then
    perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
    insert into public.financial_transactions(farm_id,source,purchase_id,date,amount_paise,payment_mode_id,notes) values(p_farm_id,'purchases',d->>'purchaseId',(d->>'date')::date,koodu_private.hundredths(d->>'amount'),d->>'paymentModeId',btrim(coalesce(d->>'notes',''))) returning to_jsonb(financial_transactions) into saved;
  when 'removeVendorPayment' then delete from public.financial_transactions where farm_id=p_farm_id and id=record_id and source='purchases' returning to_jsonb(financial_transactions) into saved;
  when 'saveTrip' then
    if record_id is not null then select to_jsonb(t) into previous from public.trips t where farm_id=p_farm_id and id=record_id; if previous is null then raise exception 'This trip is no longer available.' using errcode='P0002'; end if; end if;
    if d->>'vehicleId' is distinct from previous->>'vehicle_id' then perform koodu_private.require_active(p_farm_id,'vehicles',d->>'vehicleId'); end if;
    if d->>'driverId' is distinct from previous->>'driver_id' then perform koodu_private.require_active(p_farm_id,'drivers',d->>'driverId'); end if;
    amount := case when nullif(d->>'salary','') is null then null else koodu_private.hundredths(d->>'salary') end;
    if record_id is null then
      insert into public.trips(farm_id,code,date,vehicle_id,driver_id,destination,salary_paise,notes) values(p_farm_id,koodu_private.next_code(p_farm_id,'trip','TRP'),(d->>'date')::date,d->>'vehicleId',d->>'driverId',btrim(d->>'destination'),amount,btrim(coalesce(d->>'notes',''))) returning to_jsonb(trips) into saved;
    else
      update public.trips set date=(d->>'date')::date,vehicle_id=d->>'vehicleId',driver_id=d->>'driverId',destination=btrim(d->>'destination'),salary_paise=amount,notes=btrim(coalesce(d->>'notes','')) where farm_id=p_farm_id and id=record_id returning to_jsonb(trips) into saved;
    end if;
    created_id:=saved->>'id';
    foreach kind_key in array array['fuel','food','tolls','other'] loop
      amount:=koodu_private.hundredths(coalesce(nullif(d->>kind_key,''),'0'));
      category_key:='expense-'||kind_key;
      if amount=0 then delete from public.financial_transactions where farm_id=p_farm_id and trip_id=created_id and expense_kind=kind_key;
      else
        if not exists(select 1 from public.financial_transactions where farm_id=p_farm_id and trip_id=created_id and expense_kind=kind_key) then perform koodu_private.require_active(p_farm_id,'expense_categories',category_key); end if;
        insert into public.financial_transactions(farm_id,source,trip_id,expense_kind,category_id,date,amount_paise,notes)
          values(p_farm_id,'fleet',created_id,kind_key,category_key,(d->>'date')::date,amount,case when kind_key='other' then btrim(coalesce(d->>'otherNote','')) else '' end)
          on conflict(farm_id,trip_id,expense_kind) where source='fleet' do update set date=excluded.date,amount_paise=excluded.amount_paise,notes=excluded.notes;
      end if;
    end loop;
  when 'removeTrip' then delete from public.trips where farm_id=p_farm_id and id=record_id returning to_jsonb(trips) into saved;
  when 'recordDriverSalary' then
    perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId');
    insert into public.financial_transactions(farm_id,source,driver_id,date,amount_paise,payment_mode_id,notes) values(p_farm_id,'salary',d->>'driverId',(d->>'date')::date,koodu_private.hundredths(d->>'amount'),d->>'paymentModeId',btrim(coalesce(d->>'notes',''))) returning to_jsonb(financial_transactions) into saved;
  when 'removeDriverSalary' then delete from public.financial_transactions where farm_id=p_farm_id and id=record_id and source='salary' returning to_jsonb(financial_transactions) into saved;
  when 'saveCashAdvance' then
    if record_id is not null then select to_jsonb(a) into previous from public.cash_advances a where farm_id=p_farm_id and id=record_id; if previous is null then raise exception 'This advance is no longer available.' using errcode='P0002'; end if; end if;
    if d->>'paymentModeId' is distinct from previous->>'payment_mode_id' then perform koodu_private.require_active(p_farm_id,'payment_modes',d->>'paymentModeId'); end if;
    amount:=koodu_private.hundredths(d->>'amount');
    if record_id is not null and exists(select 1 from public.advance_matches where farm_id=p_farm_id and advance_id=record_id) then
      if d->>'direction' is distinct from previous->>'direction' then raise exception 'Remove expense matches before changing advance direction.' using errcode='23514'; end if;
      if amount<(select sum(amount_paise) from public.advance_matches where farm_id=p_farm_id and advance_id=record_id) then raise exception 'Advance amount cannot fall below its expense matches.' using errcode='23514'; end if;
      if exists(select 1 from public.advance_matches m join public.financial_transactions t on (t.farm_id,t.id)=(m.farm_id,m.transaction_id) where m.farm_id=p_farm_id and m.advance_id=record_id and t.date<(d->>'date')::date) then raise exception 'The advance cannot be dated after a matched expense.' using errcode='23514'; end if;
    end if;
    if record_id is null then
      insert into public.cash_advances(farm_id,code,date,direction,party_name,purpose,amount_paise,payment_mode_id,notes) values(p_farm_id,koodu_private.next_code(p_farm_id,'advance','ADV'),(d->>'date')::date,d->>'direction',koodu_private.clean(d->>'partyName'),btrim(d->>'purpose'),amount,d->>'paymentModeId',btrim(coalesce(d->>'notes',''))) returning to_jsonb(cash_advances) into saved;
    else
      update public.cash_advances set date=(d->>'date')::date,direction=d->>'direction',party_name=koodu_private.clean(d->>'partyName'),purpose=btrim(d->>'purpose'),amount_paise=amount,payment_mode_id=d->>'paymentModeId',notes=btrim(coalesce(d->>'notes','')) where farm_id=p_farm_id and id=record_id returning to_jsonb(cash_advances) into saved;
    end if;
  when 'removeCashAdvance' then delete from public.cash_advances where farm_id=p_farm_id and id=record_id returning to_jsonb(cash_advances) into saved;
  when 'saveAdvanceMatch' then
    if record_id is not null then select to_jsonb(m) into previous from public.advance_matches m where farm_id=p_farm_id and id=record_id; if previous is null or previous->>'advance_id' is distinct from d->>'advanceId' then raise exception 'This match is no longer available.' using errcode='P0002'; end if; end if;
    transaction_key:=d->>'transactionId'; reference_id:=substring(transaction_key from position(':' in transaction_key)+1);
    select * into expense from public.financial_transactions where farm_id=p_farm_id and id=reference_id and source=split_part(transaction_key,':',1) and source in ('purchases','fleet','salary');
    if not found then raise exception 'Choose an existing expense or payment.' using errcode='23514'; end if;
    select to_jsonb(a) into previous from public.cash_advances a where farm_id=p_farm_id and id=d->>'advanceId' and direction='out';
    if previous is null or expense.date<(previous->>'date')::date then raise exception 'Choose an outgoing advance dated on or before this expense.' using errcode='23514'; end if;
    select coalesce(sum(applied_paise) filter(where advance_id=d->>'advanceId'),0),coalesce(sum(applied_paise) filter(where transaction_id=reference_id),0) into used_a,used_t from koodu_private.allocations(p_farm_id,coalesce(record_id,''));
    amount:=koodu_private.hundredths(d->>'amount');
    if amount>(previous->>'amount_paise')::bigint-used_a or amount>expense.amount_paise-used_t then raise exception 'This exceeds the available advance or expense amount.' using errcode='23514'; end if;
    if record_id is null then
      insert into public.advance_matches(farm_id,advance_id,transaction_id,transaction_ref,amount_paise) values(p_farm_id,d->>'advanceId',reference_id,transaction_key,amount) returning to_jsonb(advance_matches) into saved;
    else
      update public.advance_matches set transaction_id=reference_id,transaction_ref=transaction_key,amount_paise=amount where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_matches) into saved;
    end if;
  when 'removeAdvanceMatch' then delete from public.advance_matches where farm_id=p_farm_id and id=record_id returning to_jsonb(advance_matches) into saved;
  else raise exception 'Unknown action.' using errcode='22023';
  end case;
  if saved is null then raise exception 'This record is no longer available.' using errcode='P0002'; end if;
  perform koodu_private.assert_finances(p_farm_id);
  update public.farms set revision=revision+1 where id=p_farm_id;
  insert into public.operation_receipts(farm_id,request_id,actor_id,action,payload,result) values(p_farm_id,p_request_id,u,p_action,d,jsonb_build_object('ok',true,'record',saved));
  return jsonb_build_object('state',public.koodu_snapshot(p_farm_id),'result',jsonb_build_object('ok',true,'record',saved),'replayed',false);
end $$;

revoke all on all functions in schema koodu_private from public,anon,authenticated;
grant execute on function koodu_private.is_member(uuid) to authenticated;
revoke all on function public.koodu_bootstrap(), public.koodu_snapshot(uuid), public.koodu_mutate(uuid,bigint,uuid,text,jsonb) from public,anon;
grant execute on function public.koodu_bootstrap(), public.koodu_snapshot(uuid), public.koodu_mutate(uuid,bigint,uuid,text,jsonb) to authenticated;
commit;
