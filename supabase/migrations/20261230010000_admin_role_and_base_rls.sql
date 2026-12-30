-- Brasfoot Web — Admin Role & Base Transfer Manager RLS
-- Restricts manual base updates (catalog_transfer_overrides writes) to admin accounts only.
-- Never uses SECURITY DEFINER in public, deprecated auth.role(), or user-editable user_metadata.
--
-- To promote an account to admin, run in the SQL Editor (service role):
--   insert into public.profiles (id, role)
--   values ('<USER_UUID>', 'admin')
--   on conflict (id) do update set role = 'admin', updated_at = now();

alter table public.profiles
  add column if not exists role text not null default 'player'
  check (role in ('player', 'admin'));

create index if not exists idx_profiles_admin
  on public.profiles(id)
  where role = 'admin';

-- Prevent self-promotion on insert/update
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and role = 'player');

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
  );

-- Catalog transfer overrides: all authenticated users can read official base updates;
-- only admins (profiles.role = 'admin' or server-controlled app_metadata) can write.
drop policy if exists "catalog_transfer_overrides_select_own" on public.catalog_transfer_overrides;
drop policy if exists "catalog_transfer_overrides_select_all" on public.catalog_transfer_overrides;
create policy "catalog_transfer_overrides_select_all" on public.catalog_transfer_overrides
  for select to authenticated
  using (true);

drop policy if exists "catalog_transfer_overrides_insert_own" on public.catalog_transfer_overrides;
drop policy if exists "catalog_transfer_overrides_insert_admin" on public.catalog_transfer_overrides;
create policy "catalog_transfer_overrides_insert_admin" on public.catalog_transfer_overrides
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'admin'
      )
      or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
      or ((select auth.jwt()) -> 'app_metadata' ->> 'is_admin') = 'true'
    )
  );

drop policy if exists "catalog_transfer_overrides_update_own" on public.catalog_transfer_overrides;
drop policy if exists "catalog_transfer_overrides_update_admin" on public.catalog_transfer_overrides;
create policy "catalog_transfer_overrides_update_admin" on public.catalog_transfer_overrides
  for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    or ((select auth.jwt()) -> 'app_metadata' ->> 'is_admin') = 'true'
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    or ((select auth.jwt()) -> 'app_metadata' ->> 'is_admin') = 'true'
  );

drop policy if exists "catalog_transfer_overrides_delete_own" on public.catalog_transfer_overrides;
drop policy if exists "catalog_transfer_overrides_delete_admin" on public.catalog_transfer_overrides;
create policy "catalog_transfer_overrides_delete_admin" on public.catalog_transfer_overrides
  for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    or ((select auth.jwt()) -> 'app_metadata' ->> 'is_admin') = 'true'
  );

