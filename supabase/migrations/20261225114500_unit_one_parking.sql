-- One unit belongs to one parking only. Already run by hand in the Supabase SQL Editor: kept here only as a record. Do not run it again.
-- Before the first `supabase db push`: supabase migration repair --status applied 20261225114500
begin;
alter table public.parking_units add constraint parking_units_one_parking unique (unit_id);
grant update (parking_id, unit_id) on public.parking_units to authenticated;
create policy admin_edit on public.parking_units for update to authenticated using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
commit;
