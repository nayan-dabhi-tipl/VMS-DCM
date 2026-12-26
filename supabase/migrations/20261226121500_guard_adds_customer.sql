-- Already run by hand in the Supabase SQL Editor on 26 Dec 2026: kept here only as a record. Do not run it again.
-- Before the first supabase db push: supabase migration repair --status applied 20261226121500
-- The guard can add a customer that is not in the list, during the outward entry.
-- Existing data is not changed. An existing name (capital or small letters) is used again, not added twice.
begin;
alter table public.customers add column added_by text;
create function public.add_customer(p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('guard'); n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); new_id uuid;
begin
  if length(n) < 2 or length(n) > 120 then raise exception 'Enter the full customer name.'; end if;
  insert into public.customers (name, added_by) values (n, p.name) on conflict do nothing returning id into new_id;
  if new_id is null then select id into new_id from public.customers where lower(btrim(name)) = lower(n); end if;
  return new_id; end $$;
revoke all on function public.add_customer(text) from public, anon, authenticated;
grant execute on function public.add_customer(text) to authenticated;
commit;
