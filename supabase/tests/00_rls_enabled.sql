-- Fails if any table in public has RLS disabled.
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity
    and c.relname <> 'spatial_ref_sys';  -- PostGIS-owned, only if installed into public

  if missing is not null then
    raise exception 'RLS is disabled on: %', missing;
  end if;
  raise notice 'ok - RLS enabled on every public table';
end $$;
