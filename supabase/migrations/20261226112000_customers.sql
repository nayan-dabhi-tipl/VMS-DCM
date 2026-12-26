-- Already run by hand in the Supabase SQL Editor on 26 Dec 2026: kept here only as a record. Do not run it again.
-- Before the first supabase db push: supabase migration repair --status applied 20261226112000
-- Customer Master, customer on outward trucks, and priority by customer and product.
-- Existing data is not changed. Old calls of create_entry (without p_customer) keep working.
begin;
create table public.customers (id uuid primary key default gen_random_uuid(), name text not null check (btrim(name) <> ''));
create unique index customers_name on public.customers (lower(btrim(name)));
create table public.customer_priorities (
  customer_id uuid not null references public.customers on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  priority smallint not null check (priority in (1, 2)),
  primary key (customer_id, product_id));
create index customer_priorities_product on public.customer_priorities (product_id);
alter table public.trucks add column customer_id uuid references public.customers on delete set null, add column customer_name text;
create index trucks_customer on public.trucks (customer_id);
alter table public.settings add column need_customer boolean not null default false;
grant update (need_customer) on public.settings to authenticated;

alter table public.customers enable row level security;
alter table public.customer_priorities enable row level security;
revoke all on public.customers, public.customer_priorities from anon, authenticated;
grant select, insert, update, delete on public.customers, public.customer_priorities to authenticated;
grant all on public.customers, public.customer_priorities to service_role;
create policy read on public.customers for select to authenticated using ((select private.my_role()) is not null);
create policy admin_add on public.customers for insert to authenticated with check ((select private.my_role()) = 'admin');
create policy admin_edit on public.customers for update to authenticated using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
create policy admin_delete on public.customers for delete to authenticated using ((select private.my_role()) = 'admin');
create policy read on public.customer_priorities for select to authenticated using ((select private.my_role()) is not null);
create policy marketing_add on public.customer_priorities for insert to authenticated with check ((select private.my_role()) = 'marketing');
create policy marketing_edit on public.customer_priorities for update to authenticated using ((select private.my_role()) = 'marketing') with check ((select private.my_role()) = 'marketing');
create policy marketing_delete on public.customer_priorities for delete to authenticated using ((select private.my_role()) = 'marketing');

-- The first version becomes an inner function; the new one adds the customer and the automatic priority.
alter function public.create_entry(text, uuid[], text, text, text, jsonb) set schema private;
revoke all on function private.create_entry(text, uuid[], text, text, text, jsonb) from public, anon, authenticated;
create function public.create_entry(p_direction text, p_products uuid[], p_truck_no text, p_driver_name text, p_driver_mobile text, p_photos jsonb default '[]', p_customer uuid default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('guard'); c public.customers; pr int; new_id bigint;
begin
  if p_customer is not null then
    if p_direction is distinct from 'out' then raise exception 'Customer is only for outward trucks.'; end if;
    select * into c from public.customers where id = p_customer;
    if c.id is null then raise exception 'Select the customer again.'; end if;
  elsif p_direction = 'out' and (select need_customer from public.settings where id = 1) then
    raise exception 'Select the customer.';
  end if;
  new_id := private.create_entry(p_direction, p_products, p_truck_no, p_driver_name, p_driver_mobile, p_photos);
  if c.id is not null then
    select coalesce(max(priority), 0) into pr from public.customer_priorities where customer_id = c.id and product_id = any (p_products);
    update public.trucks set customer_id = c.id, customer_name = c.name, priority = pr, priority_by = case when pr > 0 then 'customer and product rule' end where id = new_id;
    if pr > 0 then perform private.log(new_id, p, 'Priority: ' || (array['High','Urgent'])[pr] || ' (customer and product rule)'); end if;
  end if;
  return new_id; end $$;
revoke all on function public.create_entry(text, uuid[], text, text, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.create_entry(text, uuid[], text, text, text, jsonb, uuid) to authenticated;
alter publication supabase_realtime add table public.customers, public.customer_priorities;
commit;
