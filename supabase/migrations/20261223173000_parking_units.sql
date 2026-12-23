-- Each parking has its own units. Already run by hand in the Supabase SQL Editor: kept here only as a record. Do not run it again.
-- Before the first `supabase db push`: supabase migration repair --status applied 20261223173000
begin;
create table public.parking_units (
  parking_id uuid not null references public.parkings on delete cascade,
  unit_id uuid not null references public.units on delete cascade,
  primary key (parking_id, unit_id));
create index parking_units_unit on public.parking_units (unit_id);
alter table public.parking_units enable row level security;
revoke all on public.parking_units from anon, authenticated;
grant select, insert, delete on public.parking_units to authenticated;
grant all on public.parking_units to service_role;
create policy read on public.parking_units for select to authenticated using ((select private.my_role()) is not null);
create policy admin_add on public.parking_units for insert to authenticated with check ((select private.my_role()) = 'admin');
create policy admin_delete on public.parking_units for delete to authenticated using ((select private.my_role()) = 'admin');

create function private.check_parking_unit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.parking_units where parking_id = new.parking_id and unit_id = new.unit_id) then
    raise exception 'This unit is not assigned to your parking.'; end if;
  return new; end $$;
revoke all on function private.check_parking_unit() from public, anon, authenticated;
create trigger check_parking_unit before insert on public.trucks for each row execute function private.check_parking_unit();
alter publication supabase_realtime add table public.parking_units;
commit;
