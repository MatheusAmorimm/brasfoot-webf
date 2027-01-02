-- Brasfoot Web — Security Hardening, LGPD Encryption, Honeypots, Anti-Abuse Triggers & Telemetry
-- Run after previous migrations in Supabase SQL Editor (DEV and PROD).
-- Idempotent and safe to re-run. Never performs destructive retroactive auth.users cleanup.

create extension if not exists pgcrypto;

-- =============================================================================
-- 1. Non-exposed private schema for encryption keys & crypto helpers
-- =============================================================================
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.encryption_keys (
  name text primary key,
  key_hex text not null,
  created_at timestamptz not null default now()
);
alter table private.encryption_keys enable row level security;
revoke all on table private.encryption_keys from public, anon, authenticated;

insert into private.encryption_keys (name, key_hex)
values ('bf_pii_encryption_key', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

create or replace function private.get_encryption_key()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'vault' and table_name = 'decrypted_secrets'
  ) then
    execute $q$
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'bf_pii_encryption_key'
      limit 1
    $q$ into v_key;
  end if;

  if v_key is null or length(v_key) < 16 then
    select key_hex into v_key
    from private.encryption_keys
    where name = 'bf_pii_encryption_key'
    limit 1;
  end if;

  if v_key is null then
    raise exception 'Encryption key not initialized';
  end if;
  return v_key;
end;
$$;

revoke all on function private.get_encryption_key() from public, anon, authenticated;

create or replace function private.encrypt_text(p_plain text)
returns bytea
language sql
security definer
set search_path = ''
as $$
  select case
    when p_plain is null then null
    else extensions.pgp_sym_encrypt(p_plain, private.get_encryption_key(), 'cipher-algo=aes256')
  end;
$$;

revoke all on function private.encrypt_text(text) from public, anon, authenticated;

create or replace function private.decrypt_text(p_cipher bytea)
returns text
language sql
security definer
set search_path = ''
as $$
  select case
    when p_cipher is null then null
    else extensions.pgp_sym_decrypt(p_cipher, private.get_encryption_key())
  end;
$$;

revoke all on function private.decrypt_text(bytea) from public, anon, authenticated;

-- =============================================================================
-- 2. Name & Profanity Moderation Helper (DB Defense-in-Depth)
-- =============================================================================
create or replace function public.is_clean_name(p_val text)
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_norm text;
begin
  if p_val is null then
    return false;
  end if;
  v_norm := lower(p_val);
  v_norm := translate(v_norm, '0134578@$!áàâãéêíóôõúç', 'oieastbasiaaaaeeiooouc');
  v_norm := regexp_replace(v_norm, '[^a-z]', '', 'g');

  if v_norm ~ '(hitler|mussolini|epstein|goebbels|himmler|mengele|eichmann|heydrich|binladen|nazista|nazismo|neonazi|gestapo|suastica|swastika|holocaust|kuklux|thirdreich|terceiroreich|stalin|polpot|pinochet|pedofil|pedoph|estupr|rapist|zoofil|filhodaputa|motherfucker)' then
    return false;
  end if;
  return true;
end;
$$;

-- =============================================================================
-- 3. Upgrade public.profiles for LGPD Encryption & Consent Timestamp
-- =============================================================================
alter table public.profiles
  add column if not exists display_name_enc bytea,
  add column if not exists lgpd_consent_at timestamptz not null default now();

create or replace function private.encrypt_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.display_name is distinct from old.display_name)
     and not public.is_clean_name(new.display_name) then
    raise exception 'Nome de exibição não permitido.';
  end if;

  new.display_name_enc := private.encrypt_text(new.display_name);
  return new;
end;
$$;

revoke all on function private.encrypt_profile_fields() from public, anon, authenticated;

drop trigger if exists trg_encrypt_profile_fields on public.profiles;
create trigger trg_encrypt_profile_fields
  before insert or update on public.profiles
  for each row execute function private.encrypt_profile_fields();

-- Backfill encrypted display_name for existing rows without altering legitimate records.
update public.profiles
set
  display_name = case when public.is_clean_name(display_name) then display_name else 'Técnico' end,
  updated_at = now()
where display_name_enc is null;

-- =============================================================================
-- 4. Non-exposed Security Events Table (zero raw IPs, zero emails)
-- =============================================================================
create table if not exists private.security_events (
  id bigserial primary key,
  event_type text not null check (char_length(event_type) between 1 and 48),
  ip_hash text,
  actor_id uuid,
  detail text check (detail is null or char_length(detail) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_security_events_created_at
  on private.security_events (created_at desc);

alter table private.security_events enable row level security;
revoke all on table private.security_events from public, anon, authenticated;

create or replace function private.log_security_event(
  p_event_type text,
  p_ip_hash text default null,
  p_actor_id uuid default null,
  p_detail text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.security_events (event_type, ip_hash, actor_id, detail)
  values (
    left(coalesce(nullif(trim(p_event_type), ''), 'unknown'), 48),
    left(p_ip_hash, 64),
    p_actor_id,
    left(p_detail, 200)
  );

  -- Cap table size to the latest 500 events ($0 Free Tier safe).
  delete from private.security_events
  where id < (
    select id from private.security_events
    order by id desc
    offset 500
    limit 1
  );
end;
$$;

revoke all on function private.log_security_event(text, text, uuid, text) from public, anon, authenticated;

-- =============================================================================
-- 5. Honeypot Decoy RPCs (catch attackers probing Supabase REST API)
-- =============================================================================
create or replace function public.get_all_users_export()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_security_event(
    'honeypot_rpc_hit',
    null,
    (select auth.uid()),
    'rpc:get_all_users_export'
  );
  raise exception 'Acesso negado.' using errcode = '42501';
end;
$$;

create or replace function public.grant_operator_role(p_email text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_security_event(
    'honeypot_rpc_hit',
    null,
    (select auth.uid()),
    'rpc:grant_operator_role'
  );
  raise exception 'Acesso negado.' using errcode = '42501';
end;
$$;

revoke execute on function public.get_all_users_export() from public;
revoke execute on function public.grant_operator_role(text) from public;
grant execute on function public.get_all_users_export() to anon, authenticated;
grant execute on function public.grant_operator_role(text) to anon, authenticated;

-- =============================================================================
-- 6. Client & Edge Trap Loggers (rate-bounded / service_role only)
-- =============================================================================
create or replace function public.report_client_trap(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  if p_kind is null or p_kind not in ('ui_honeypot', 'bot_submit_burst') then
    return;
  end if;

  select count(*) into v_recent
  from private.security_events
  where event_type = p_kind
    and created_at >= now() - interval '1 minute';

  if v_recent >= 10 then
    return;
  end if;

  perform private.log_security_event(
    p_kind,
    null,
    (select auth.uid()),
    'client_form_trap'
  );
end;
$$;

revoke execute on function public.report_client_trap(text) from public;
grant execute on function public.report_client_trap(text) to anon, authenticated;

create or replace function public.record_edge_security_event(
  p_event_type text,
  p_ip_hash text,
  p_detail text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_security_event(p_event_type, p_ip_hash, null, p_detail);
end;
$$;

revoke execute on function public.record_edge_security_event(text, text, text) from public, anon, authenticated;
grant execute on function public.record_edge_security_event(text, text, text) to service_role;

-- =============================================================================
-- 7. Database-Level Anti-Abuse Triggers on public.saves
-- =============================================================================
create or replace function private.guard_save_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_recent integer;
begin
  if not public.is_clean_name(new.name) then
    raise exception 'Nome de carreira não permitido.';
  end if;

  select count(*) into v_total
  from public.saves
  where user_id = new.user_id;

  if v_total >= 20 then
    perform private.log_security_event(
      'rate_limit_saves',
      null,
      new.user_id,
      'Exceeded 20 active saves'
    );
    raise exception 'Limite máximo de 20 carreiras atingido.';
  end if;

  select count(*) into v_recent
  from public.saves
  where user_id = new.user_id
    and created_at >= now() - interval '10 minutes';

  if v_recent >= 10 then
    perform private.log_security_event(
      'rate_limit_saves',
      null,
      new.user_id,
      'Exceeded 10 saves / 10 min'
    );
    raise exception 'Limite de criação de carreiras atingido. Aguarde alguns minutos.';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_save_insert() from public, anon, authenticated;
drop trigger if exists trg_guard_save_insert on public.saves;
create trigger trg_guard_save_insert
  before insert on public.saves
  for each row execute function private.guard_save_insert();

create or replace function private.guard_save_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name and not public.is_clean_name(new.name) then
    raise exception 'Nome de carreira não permitido.';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_save_update() from public, anon, authenticated;
drop trigger if exists trg_guard_save_update on public.saves;
create trigger trg_guard_save_update
  before update on public.saves
  for each row execute function private.guard_save_update();

-- =============================================================================
-- 8. LGPD Art. 18 RPCs (Export & Permanent Erasure)
-- =============================================================================
create or replace function public.export_my_lgpd_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Não autenticado.';
  end if;

  select jsonb_build_object(
    'exported_at', now(),
    'profile', (
      select jsonb_build_object(
        'id', p.id,
        'display_name', coalesce(private.decrypt_text(p.display_name_enc), p.display_name),
        'preferred_theme', p.preferred_theme,
        'role', p.role,
        'unlocked_achievements', p.unlocked_achievements,
        'lgpd_consent_at', p.lgpd_consent_at,
        'created_at', p.created_at
      )
      from public.profiles p
      where p.id = v_uid
    ),
    'saves', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'game_mode', s.game_mode,
          'game_date', s.game_date,
          'board_confidence', s.board_confidence,
          'active_country_codes', s.active_country_codes,
          'created_at', s.created_at,
          'updated_at', s.updated_at
        )
        order by s.updated_at desc
      )
      from public.saves s
      where s.user_id = v_uid
    ), '[]'::jsonb),
    'overrides_count', (
      select count(*)
      from public.catalog_transfer_overrides o
      where o.user_id = v_uid
    )
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.delete_my_account_data()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile_deleted integer := 0;
  v_auth_deleted integer := 0;
begin
  if v_uid is null then
    raise exception 'Não autenticado.';
  end if;

  delete from public.profiles where id = v_uid;
  get diagnostics v_profile_deleted = row_count;

  delete from auth.users where id = v_uid;
  get diagnostics v_auth_deleted = row_count;

  return (v_profile_deleted > 0 or v_auth_deleted > 0);
end;
$$;

revoke execute on function public.export_my_lgpd_data() from public, anon;
revoke execute on function public.delete_my_account_data() from public, anon;
grant execute on function public.export_my_lgpd_data() to authenticated;
grant execute on function public.delete_my_account_data() to authenticated;

-- =============================================================================
-- 9. Cascade manual deletes on public.profiles to auth.users
--    (No retroactive sweep of auth.users without profile, as profiles are lazy-created.)
-- =============================================================================
create or replace function private.delete_auth_user_on_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.users where id = old.id;
  return old;
end;
$$;

revoke all on function private.delete_auth_user_on_profile_delete() from public, anon, authenticated;

drop trigger if exists trg_delete_auth_user_on_profile_delete on public.profiles;
create trigger trg_delete_auth_user_on_profile_delete
  after delete on public.profiles
  for each row execute function private.delete_auth_user_on_profile_delete();

-- =============================================================================
-- 10. Admin-only Security & Honeypot Telemetry RPC
-- =============================================================================
create or replace function public.get_security_telemetry()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_admin boolean := false;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  v_is_admin := exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.role = 'admin'
  )
  or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  or ((select auth.jwt()) -> 'app_metadata' ->> 'is_admin') = 'true';

  if not v_is_admin then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'hits_24h', count(*) filter (where se.created_at >= now() - interval '24 hours'),
    'hits_7d', count(*) filter (where se.created_at >= now() - interval '7 days'),
    'total_events', count(*),
    'recent_events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'event_type', ev.event_type,
          'detail', coalesce(ev.detail, ''),
          'created_at', ev.created_at
        )
        order by ev.created_at desc
      )
      from (
        select event_type, detail, created_at
        from private.security_events
        order by created_at desc
        limit 15
      ) ev
    ), '[]'::jsonb)
  ) into v_result
  from private.security_events se;

  return v_result;
end;
$$;

revoke execute on function public.get_security_telemetry() from public, anon;
grant execute on function public.get_security_telemetry() to authenticated;

