-- Supabase may create this platform event trigger in new projects. Its owner
-- can continue to run it; API clients never need EXECUTE on an event trigger.
begin;
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
  end if;
end $$;
commit;
