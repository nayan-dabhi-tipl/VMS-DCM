-- Vehicle Management System: tables, security rules and actions. No data is added here.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------- tables ----------
create table public.parkings (id uuid primary key default gen_random_uuid(), name text not null check (btrim(name) <> ''));
create unique index parkings_name on public.parkings (lower(btrim(name)));
create table public.units (id uuid primary key default gen_random_uuid(), name text not null check (btrim(name) <> ''));
create unique index units_name on public.units (lower(btrim(name)));
create table public.gates (id uuid primary key default gen_random_uuid(), unit_id uuid not null references public.units, name text not null check (btrim(name) <> ''));
create unique index gates_name on public.gates (lower(btrim(name)));
create table public.products (id uuid primary key default gen_random_uuid(), gate_id uuid not null references public.gates,
  direction text not null check (direction in ('out','in')), name text not null check (btrim(name) <> ''));
create unique index products_name on public.products (gate_id, direction, lower(btrim(name)));

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  user_id text not null check (user_id ~ '^[a-z0-9._-]{3,40}$') unique,
  name text not null check (btrim(name) <> ''),
  role text not null check (role in ('admin','guard','gps','safety','qad','sales','marketing','gate')),
  parking_id uuid references public.parkings, gate_id uuid references public.gates,
  active boolean not null default true, must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role in ('guard','gps','safety')) = (parking_id is not null)),
  check ((role = 'gate') = (gate_id is not null)));

create table public.settings (id int primary key default 1 check (id = 1),
  need_guard_photo boolean not null default true, need_gps_photo boolean not null default false,
  need_safety_photo boolean not null default false, tone boolean not null default true);
insert into public.settings default values;

create table public.trucks (
  id bigint generated always as identity primary key,
  truck_no text not null, truck_key text generated always as (regexp_replace(upper(truck_no), '[^A-Z0-9]', '', 'g')) stored,
  direction text not null check (direction in ('out','in')),
  unit_id uuid not null references public.units, gate_id uuid not null references public.gates, parking_id uuid not null references public.parkings,
  unit_name text not null, gate_name text not null, parking_name text not null,
  driver_name text not null, driver_mobile text not null check (driver_mobile ~ '^[0-9]{10}$'),
  gps text check (gps in ('pending','yes','no')), safety text not null default 'pending' check (safety in ('pending','ok','no')),
  sales text check (sales in ('pending','ok','no')), qad text check (qad in ('sent','done')),
  priority smallint not null default 0 check (priority between 0 and 2), priority_by text,
  entered_at timestamptz not null default now(), called_at timestamptz, closed_at timestamptz,
  check ((direction = 'out') = (gps is not null) and (direction = 'out') = (sales is not null)),
  check (closed_at is null or called_at is not null));
create unique index trucks_one_open on public.trucks (truck_key) where closed_at is null;
create index trucks_gate on public.trucks (gate_id, closed_at);
create index trucks_parking on public.trucks (parking_id, closed_at);

create table public.truck_products (truck_id bigint not null references public.trucks on delete cascade,
  product_id uuid references public.products on delete set null, product_name text not null, primary key (truck_id, product_name));
create table public.truck_photos (id bigint generated always as identity primary key, truck_id bigint not null references public.trucks on delete cascade,
  path text not null unique, name text not null, stage text not null check (stage in ('guard','gps','safety')), added_by text not null, added_at timestamptz not null default now());
create index truck_photos_truck on public.truck_photos (truck_id);
create table public.truck_log (id bigint generated always as identity primary key, truck_id bigint not null references public.trucks on delete cascade,
  user_id uuid references auth.users on delete set null, user_name text not null, action text not null, at timestamptz not null default now());
create index truck_log_truck on public.truck_log (truck_id);
create table public.popup_seen (truck_id bigint primary key references public.trucks on delete cascade, priority smallint not null, seen_by text not null, at timestamptz not null default now());

-- ---------- who is signed in ----------
-- Empty for a disabled user, and until the first password change is done.
create function private.my_role() returns text language sql stable security definer set search_path = '' as
$$ select p.role from public.profiles p where p.id = auth.uid() and p.active and not p.must_change_password $$;
create function private.is_ready(t public.trucks) returns boolean language sql immutable set search_path = '' as
$$ select t.safety = 'ok' and (t.direction = 'in' or (t.gps = 'yes' and t.sales = 'ok')) $$;
create function private.can_see(t public.trucks) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case p.role
    when 'admin' then true when 'sales' then true when 'marketing' then true
    when 'guard' then t.parking_id = p.parking_id
    when 'safety' then t.parking_id = p.parking_id
    when 'gps' then t.parking_id = p.parking_id and t.direction = 'out'
    when 'qad' then t.qad is not null
    when 'gate' then t.gate_id = p.gate_id and (t.called_at is not null or private.is_ready(t))
    else false end
  from public.profiles p where p.id = auth.uid() and p.active and not p.must_change_password), false) $$;

-- ---------- security rules ----------
do $$ declare x text; begin
  foreach x in array array['parkings','units','gates','products','profiles','settings','trucks','truck_products','truck_photos','truck_log','popup_seen'] loop
    execute format('alter table public.%I enable row level security', x);
    execute format('revoke all on public.%I from anon, authenticated', x);
    execute format('grant select on public.%I to authenticated', x);
    execute format('grant all on public.%I to service_role', x);
  end loop;
  foreach x in array array['parkings','units','gates','products'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', x);
    execute format('create policy read on public.%I for select to authenticated using ((select private.my_role()) is not null)', x);
    execute format('create policy admin_add on public.%I for insert to authenticated with check ((select private.my_role()) = ''admin'')', x);
    execute format('create policy admin_edit on public.%I for update to authenticated using ((select private.my_role()) = ''admin'') with check ((select private.my_role()) = ''admin'')', x);
    execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.my_role()) = ''admin'')', x);
  end loop;
  foreach x in array array['truck_products','truck_photos','truck_log','popup_seen'] loop
    execute format('create policy read on public.%I for select to authenticated using (exists (select 1 from public.trucks t where t.id = truck_id))', x);
  end loop;
end $$;
create policy read on public.trucks for select to authenticated using (private.can_see(trucks));
create policy read on public.settings for select to authenticated using ((select private.my_role()) is not null);
grant update (need_guard_photo, need_gps_photo, need_safety_photo, tone) on public.settings to authenticated;
create policy admin_edit on public.settings for update to authenticated using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
-- A user always sees the own profile, so the app knows that a password change is due.
create policy read on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.my_role()) = 'admin');
grant update (name, role, parking_id, gate_id, active) on public.profiles to authenticated;
create policy admin_edit on public.profiles for update to authenticated using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');

create function private.keep_one_admin() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.active and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) then
    perform pg_advisory_xact_lock(7001);
    if not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
      raise exception 'At least one active admin is required.'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;
create trigger keep_one_admin before update or delete on public.profiles for each row execute function private.keep_one_admin();

-- ---------- helpers for the actions ----------
create function private.need_role(variadic roles text[]) returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare p public.profiles; begin
  select * into p from public.profiles where id = auth.uid() and active and not must_change_password;
  if p.id is null then raise exception 'Please sign in again.'; end if;
  if not (p.role = any (roles)) then raise exception 'Your role cannot do this.'; end if;
  return p; end $$;
-- Locks the truck, so two users cannot change it at the same moment.
create function private.open_truck(p_truck bigint, p public.profiles) returns public.trucks language plpgsql security definer set search_path = '' as $$
declare t public.trucks; begin
  select * into t from public.trucks where id = p_truck for update;
  if t.id is null or (p.parking_id is not null and t.parking_id <> p.parking_id) or (p.gate_id is not null and t.gate_id <> p.gate_id) then
    raise exception 'Truck not found.'; end if;
  if t.closed_at is not null then raise exception 'This record is already closed.'; end if;
  return t; end $$;
create function private.not_called(t public.trucks) returns void language plpgsql immutable set search_path = '' as $$
begin if t.called_at is not null then raise exception 'This truck is already called.'; end if; end $$;
create function private.log(p_truck bigint, p public.profiles, p_action text) returns void language sql security definer set search_path = '' as
$$ insert into public.truck_log (truck_id, user_id, user_name, action) values (p_truck, p.id, p.name, p_action) $$;
-- p_photos: [{"path": "<own user id>/<file>", "name": "<file name>"}], uploaded before the action is called.
create function private.add_photos(p_truck bigint, p public.profiles, p_photos jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare f jsonb; needed boolean; begin
  for f in select * from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) loop
    if split_part(f->>'path', '/', 1) is distinct from p.id::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'truck-photos' and o.name = f->>'path') then raise exception 'Photo upload is not complete.'; end if;
    insert into public.truck_photos (truck_id, path, name, stage, added_by) values (p_truck, f->>'path', left(coalesce(f->>'name', 'photo'), 200), p.role, p.name);
  end loop;
  select case p.role when 'guard' then need_guard_photo when 'gps' then need_gps_photo else need_safety_photo end into needed from public.settings;
  if needed and not exists (select 1 from public.truck_photos where truck_id = p_truck and stage = p.role) then raise exception 'Add a photo or file first.'; end if;
end $$;

-- ---------- actions, one per button ----------
create function public.create_entry(p_direction text, p_products uuid[], p_truck_no text, p_driver_name text, p_driver_mobile text, p_photos jsonb default '[]')
returns bigint language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('guard'); g public.gates; u public.units; park text; n int; gates_n int; new_id bigint; no text := btrim(regexp_replace(upper(coalesce(p_truck_no, '')), '\s+', ' ', 'g'));
begin
  if length(regexp_replace(no, '[^A-Z0-9]', '', 'g')) < 6 then raise exception 'Enter the full truck number.'; end if;
  if btrim(coalesce(p_driver_name, '')) = '' then raise exception 'Enter the driver name.'; end if;
  if coalesce(p_driver_mobile, '') !~ '^[0-9]{10}$' then raise exception 'Enter a 10 digit mobile number.'; end if;
  select count(*), count(distinct gate_id) into n, gates_n from public.products where id = any (p_products) and direction = p_direction;
  if n = 0 or n <> (select count(distinct x) from unnest(p_products) x) then raise exception 'Select the products again.'; end if;
  if gates_n > 1 then raise exception 'Products of two gates cannot go in one entry.'; end if;
  select gt.* into g from public.gates gt join public.products pr on pr.gate_id = gt.id where pr.id = any (p_products) limit 1;
  select * into u from public.units where id = g.unit_id;
  select name into park from public.parkings where id = p.parking_id;
  begin
    insert into public.trucks (truck_no, direction, unit_id, gate_id, parking_id, unit_name, gate_name, parking_name, driver_name, driver_mobile, gps, sales)
    values (no, p_direction, u.id, g.id, p.parking_id, u.name, g.name, park, btrim(p_driver_name), p_driver_mobile,
      case when p_direction = 'out' then 'pending' end, case when p_direction = 'out' then 'pending' end) returning id into new_id;
  exception when unique_violation then raise exception 'This truck already has an open entry.'; end;
  insert into public.truck_products select new_id, id, name from public.products where id = any (p_products);
  perform private.add_photos(new_id, p, p_photos);
  perform private.log(new_id, p, 'Entry saved');
  return new_id; end $$;

create function public.set_gps(p_truck bigint, p_ok boolean, p_photos jsonb default '[]') returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('gps'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if p_ok is null then raise exception 'Choose Yes or No.'; end if;
  if t.direction <> 'out' then raise exception 'GPS is only for outward trucks.'; end if;
  perform private.add_photos(t.id, p, p_photos);
  update public.trucks set gps = case when p_ok then 'yes' else 'no' end where id = t.id;
  perform private.log(t.id, p, case when p_ok then 'GPS: Yes' else 'GPS: No' end); end $$;

create function public.set_safety(p_truck bigint, p_ok boolean, p_photos jsonb default '[]') returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('safety'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if p_ok is null then raise exception 'Choose OK or Reject.'; end if;
  if p_ok and t.qad = 'sent' then raise exception 'Wait for QAD.'; end if;
  perform private.add_photos(t.id, p, p_photos);
  update public.trucks set safety = case when p_ok then 'ok' else 'no' end where id = t.id;
  perform private.log(t.id, p, case when p_ok then 'Safety OK' else 'Safety rejected' end); end $$;

create function public.send_to_qad(p_truck bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('safety'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if t.safety <> 'pending' or t.qad is not null then raise exception 'This truck cannot be sent to QAD now.'; end if;
  update public.trucks set qad = 'sent' where id = t.id; perform private.log(t.id, p, 'Sent to QAD'); end $$;

create function public.qad_done(p_truck bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('qad'); t public.trucks := private.open_truck(p_truck, p); begin
  if t.qad is distinct from 'sent' then raise exception 'No QAD is pending for this truck.'; end if;
  update public.trucks set qad = 'done' where id = t.id; perform private.log(t.id, p, 'QAD done'); end $$;

create function public.set_sales(p_truck bigint, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('sales'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if p_ok is null then raise exception 'Choose OK or Reject.'; end if;
  if t.direction <> 'out' then raise exception 'Sales check is only for outward trucks.'; end if;
  update public.trucks set sales = case when p_ok then 'ok' else 'no' end where id = t.id;
  perform private.log(t.id, p, case when p_ok then 'Sales OK' else 'Sales rejected' end); end $$;

create function public.set_priority(p_truck bigint, p_priority int) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('sales', 'marketing'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if p_priority is null or p_priority not between 0 and 2 then raise exception 'Choose a priority.'; end if;
  update public.trucks set priority = p_priority, priority_by = p.name where id = t.id;
  perform private.log(t.id, p, 'Priority: ' || (array['Normal','High','Urgent'])[p_priority + 1]); end $$;

create function public.call_to_gate(p_truck bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('gate'); t public.trucks := private.open_truck(p_truck, p); begin
  perform private.not_called(t);
  if not private.is_ready(t) then raise exception 'This truck is not ready.'; end if;
  update public.trucks set called_at = now() where id = t.id; perform private.log(t.id, p, 'Called to ' || t.gate_name); end $$;

create function public.gate_entry(p_truck bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('gate'); t public.trucks := private.open_truck(p_truck, p); begin
  if t.called_at is null then raise exception 'Call this truck first.'; end if;
  update public.trucks set closed_at = now() where id = t.id; perform private.log(t.id, p, 'Gate entry done, record closed'); end $$;

create function public.popup_later(p_truck bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.need_role('gate'); t public.trucks := private.open_truck(p_truck, p); begin
  insert into public.popup_seen (truck_id, priority, seen_by) values (t.id, t.priority, p.name)
  on conflict (truck_id) do update set priority = excluded.priority, seen_by = excluded.seen_by, at = now(); end $$;

-- Only signed-in users can run the actions.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.proname in ('create_entry','set_gps','set_safety','send_to_qad','qad_done','set_sales','set_priority','call_to_gate','gate_entry','popup_later')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('my_role','can_see')) or (n.nspname = 'public' and p.proname in ('create_entry','set_gps','set_safety','send_to_qad','qad_done','set_sales','set_priority','call_to_gate','gate_entry','popup_later')) loop
    execute format('grant execute on function %s to authenticated', f);
  end loop; end $$;

-- ---------- photos: private bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('truck-photos', 'truck-photos', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']);
create policy vms_photo_add on storage.objects for insert to authenticated
  with check (bucket_id = 'truck-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.my_role()) in ('guard','gps','safety'));
create policy vms_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'truck-photos' and (((storage.foldername(name))[1] = (select auth.uid())::text and (select private.my_role()) is not null)
    or exists (select 1 from public.truck_photos f where f.path = storage.objects.name)));

-- ---------- live updates ----------
alter publication supabase_realtime add table public.trucks, public.popup_seen, public.settings, public.parkings, public.units, public.gates, public.products;
commit;
