-- Brasfoot Web — Initial Schema (Supabase / PostgreSQL)
-- Strict UUID PKs, indexed foreign keys, and O(1) RLS policies using denormalized user_id.
-- No SECURITY DEFINER functions in public, no deprecated auth.role(), no user_metadata checks.

-- Enable pgcrypto if not already enabled (gen_random_uuid is built-in on PG 13+)
create extension if not exists pgcrypto;

-- 1. User Profiles & Global Achievements
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Técnico',
  preferred_theme text not null default 'dark'
    check (preferred_theme in ('dark', 'classic', 'light')),
  unlocked_achievements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Game Saves
create table if not exists public.saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  game_mode text not null check (game_mode in ('classic', 'realistic')),
  game_date date not null,
  user_club_id uuid,
  board_confidence integer not null default 70
    check (board_confidence between 0 and 100),
  active_country_codes text[] not null default '{}',
  rng_state bigint not null default 123456789,
  snapshot_version integer not null default 1,
  world_state jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saves_user_id on public.saves(user_id);

-- 3. Regions (per save)
create table if not exists public.regions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  country_code text not null,
  name text not null,
  confederation text not null
    check (confederation in ('CONMEBOL', 'UEFA', 'CONCACAF', 'AFC', 'CAF', 'OFC')),
  calendar_type text not null check (calendar_type in ('annual', 'european')),
  climate_zone text not null
    check (climate_zone in (
      'tropical', 'subtropical', 'temperate_atlantic', 'temperate_continental',
      'mediterranean', 'nordic', 'arid', 'southern_temperate'
    )),
  hemisphere text not null check (hemisphere in ('north', 'south')),
  unique (save_id, country_code)
);

create index if not exists idx_regions_user_id on public.regions(user_id);
create index if not exists idx_regions_save_id on public.regions(save_id);

-- 4. Leagues & Cups (per save)
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  region_id uuid not null references public.regions(id) on delete cascade,
  name text not null,
  competition_type text not null
    check (competition_type in ('league', 'state_cup', 'national_cup', 'continental_cup', 'international')),
  division integer not null default 1,
  club_count integer not null,
  promoted_count integer not null default 0,
  relegated_count integer not null default 0,
  double_round_robin boolean not null default true,
  state_code text,
  season_start_month integer not null check (season_start_month between 1 and 12),
  season_end_month integer not null check (season_end_month between 1 and 12)
);

create index if not exists idx_leagues_user_id on public.leagues(user_id);
create index if not exists idx_leagues_save_id on public.leagues(save_id);
create index if not exists idx_leagues_region_id on public.leagues(region_id);

-- 5. Seasons
create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete cascade,
  season_number integer not null,
  label text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('upcoming', 'active', 'completed')),
  champion_club_id uuid,
  standings jsonb not null default '[]'::jsonb,
  unique (save_id, league_id, season_number)
);

create index if not exists idx_seasons_user_id on public.seasons(user_id);
create index if not exists idx_seasons_save_league on public.seasons(save_id, league_id);
create index if not exists idx_seasons_league_id on public.seasons(league_id);

-- 6. Clubs
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  region_id uuid not null references public.regions(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete restrict,
  slug text not null,
  name text not null,
  primary_color text not null default '#16a34a',
  secondary_color text not null default '#ffffff',
  stadium_name text not null default 'Estádio Municipal',
  stadium_capacity integer not null default 15000,
  stadium_naming_rights text,
  pitch_condition integer not null default 100 check (pitch_condition between 0 and 100),
  coach_name text not null default 'Técnico',
  reputation integer not null default 50 check (reputation between 1 and 100),
  youth_level integer not null default 50 check (youth_level between 1 and 100),
  balance bigint not null default 5000000,
  total_debt bigint not null default 0,
  monthly_wage_bill bigint not null default 0,
  missed_payments integer not null default 0,
  transferban_until date,
  ffp_points_deducted integer not null default 0,
  tactics jsonb not null default '{}'::jsonb,
  cohesion integer not null default 60 check (cohesion between 0 and 100),
  unique (save_id, slug)
);

create index if not exists idx_clubs_user_id on public.clubs(user_id);
create index if not exists idx_clubs_save_id on public.clubs(save_id);
create index if not exists idx_clubs_league_id on public.clubs(league_id);
create index if not exists idx_clubs_region_id on public.clubs(region_id);

-- 7. Players
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  club_id uuid references public.clubs(id) on delete set null,
  name text not null,
  age integer not null check (age between 15 and 50),
  nationality_code text not null,
  primary_position text not null,
  secondary_positions text[] not null default '{}',
  preferred_foot text not null check (preferred_foot in ('left', 'right', 'both')),
  attributes jsonb not null,
  overall integer not null check (overall between 1 and 99),
  potential integer not null check (potential between 1 and 99),
  play_styles text[] not null default '{}',
  market_value bigint not null default 0,
  wage bigint not null default 0,
  contract_end_date date not null,
  release_clause_domestic bigint,
  release_clause_international bigint,
  morale integer not null default 75 check (morale between 0 and 100),
  stamina integer not null default 100 check (stamina between 0 and 100),
  injured_until date,
  suspended_matches integer not null default 0,
  is_youth boolean not null default false,
  is_starter boolean not null default false,
  season_stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_players_user_id on public.players(user_id);
create index if not exists idx_players_save_id on public.players(save_id);
create index if not exists idx_players_club_id on public.players(club_id);

-- 8. Player History Snapshots (Recharts evolution)
create table if not exists public.player_history_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  recorded_date date not null,
  overall integer not null check (overall between 1 and 99),
  market_value bigint not null default 0
);

create index if not exists idx_player_history_user_id on public.player_history_snapshots(user_id);
create index if not exists idx_player_history_player_date on public.player_history_snapshots(player_id, recorded_date);
create index if not exists idx_player_history_save_id on public.player_history_snapshots(save_id);

-- 9. Transfer Contracts, Installments & Mandatory Buy Triggers
create table if not exists public.contracts_and_clauses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  from_club_id uuid references public.clubs(id) on delete set null,
  to_club_id uuid not null references public.clubs(id) on delete cascade,
  contract_type text not null check (contract_type in ('permanent', 'loan')),
  total_fee bigint not null default 0,
  remaining_installments integer not null default 0,
  installment_amount bigint not null default 0,
  sell_on_percentage numeric(5, 2) not null default 0,
  wage_split_percentage numeric(5, 2) not null default 100,
  buy_option_fee bigint,
  mandatory_buy_trigger jsonb,
  status text not null default 'active'
    check (status in ('active', 'triggered', 'completed', 'cancelled')),
  created_date date not null
);

create index if not exists idx_contracts_user_id on public.contracts_and_clauses(user_id);
create index if not exists idx_contracts_save_id on public.contracts_and_clauses(save_id);
create index if not exists idx_contracts_player_id on public.contracts_and_clauses(player_id);
create index if not exists idx_contracts_to_club_id on public.contracts_and_clauses(to_club_id);

-- 10. Sponsorships (Realistic Mode)
create table if not exists public.sponsorships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  slot text not null check (slot in ('master', 'sleeve', 'back', 'shorts', 'naming_rights')),
  sponsor_name text not null,
  annual_value bigint not null,
  performance_bonus bigint not null default 0,
  start_date date not null,
  end_date date not null,
  active boolean not null default true
);

create index if not exists idx_sponsorships_user_id on public.sponsorships(user_id);
create index if not exists idx_sponsorships_save_club on public.sponsorships(save_id, club_id);

-- 11. Bank Loans (Realistic Mode)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  bank_name text not null,
  principal bigint not null,
  remaining_balance bigint not null,
  monthly_interest_rate numeric(6, 4) not null,
  monthly_payment bigint not null,
  remaining_months integer not null,
  start_date date not null,
  active boolean not null default true
);

create index if not exists idx_loans_user_id on public.loans(user_id);
create index if not exists idx_loans_save_club on public.loans(save_id, club_id);

-- 12. Stadium Events (Realistic Mode)
create table if not exists public.stadium_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  event_name text not null,
  event_type text not null check (event_type in ('concert', 'festival', 'corporate')),
  event_date date not null,
  revenue bigint not null,
  pitch_wear integer not null default 12 check (pitch_wear between 1 and 50),
  processed boolean not null default false
);

create index if not exists idx_stadium_events_user_id on public.stadium_events(user_id);
create index if not exists idx_stadium_events_save_club on public.stadium_events(save_id, club_id);

-- 13. Fixtures
create table if not exists public.fixtures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  round integer not null,
  stage text not null default 'regular',
  match_date date not null,
  home_club_id uuid not null references public.clubs(id) on delete cascade,
  away_club_id uuid not null references public.clubs(id) on delete cascade,
  home_goals integer,
  away_goals integer,
  weather jsonb,
  status text not null default 'scheduled' check (status in ('scheduled', 'played'))
);

create index if not exists idx_fixtures_user_id on public.fixtures(user_id);
create index if not exists idx_fixtures_save_date on public.fixtures(save_id, match_date);
create index if not exists idx_fixtures_season_id on public.fixtures(season_id);
create index if not exists idx_fixtures_league_id on public.fixtures(league_id);

-- 14. Match Logs
create table if not exists public.match_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  home_xg numeric(4, 2) not null default 0,
  away_xg numeric(4, 2) not null default 0,
  home_possession integer not null default 50,
  home_shots integer not null default 0,
  away_shots integer not null default 0,
  events jsonb not null default '[]'::jsonb,
  player_ratings jsonb not null default '{}'::jsonb,
  attendance integer not null default 0,
  gate_revenue bigint not null default 0
);

create index if not exists idx_match_logs_user_id on public.match_logs(user_id);
create index if not exists idx_match_logs_save_id on public.match_logs(save_id);
create index if not exists idx_match_logs_fixture_id on public.match_logs(fixture_id);

-- 15. Awards
create table if not exists public.awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  league_id uuid references public.leagues(id) on delete set null,
  award_type text not null,
  period_label text not null,
  awarded_date date not null,
  winner_player_id uuid references public.players(id) on delete set null,
  winner_club_id uuid references public.clubs(id) on delete set null,
  winner_name text not null,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists idx_awards_user_id on public.awards(user_id);
create index if not exists idx_awards_save_id on public.awards(save_id);
create index if not exists idx_awards_season_id on public.awards(season_id);

-- 16. Press / News Headlines
create table if not exists public.news_headlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  save_id uuid not null references public.saves(id) on delete cascade,
  published_date date not null,
  category text not null,
  title text not null,
  body text not null,
  related_club_id uuid references public.clubs(id) on delete set null
);

create index if not exists idx_news_user_id on public.news_headlines(user_id);
create index if not exists idx_news_save_date on public.news_headlines(save_id, published_date desc);

-- 17. Manual Catalog Transfer Overrides (Transfer Manager Screen)
create table if not exists public.catalog_transfer_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  player_id uuid not null,
  player_name text not null,
  from_club_id uuid,
  to_club_id uuid,
  override_type text not null
    check (override_type in ('transfer', 'free_agent', 'attribute_update', 'contract_update')),
  fee bigint not null default 0,
  notes text,
  effective_date date not null default current_date,
  patch_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_catalog_overrides_user_id on public.catalog_transfer_overrides(user_id);
create index if not exists idx_catalog_overrides_player_id on public.catalog_transfer_overrides(player_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Enabled on ALL tables with explicit policies
-- =============================================================================

alter table public.profiles enable row level security;
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

do $$
declare
  tbl text;
  owned_tables text[] := array[
    'saves',
    'regions',
    'leagues',
    'seasons',
    'clubs',
    'players',
    'player_history_snapshots',
    'contracts_and_clauses',
    'sponsorships',
    'loans',
    'stadium_events',
    'fixtures',
    'match_logs',
    'awards',
    'news_headlines',
    'catalog_transfer_overrides'
  ];
begin
  foreach tbl in array owned_tables loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_select_own', tbl);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      tbl || '_select_own', tbl
    );
    execute format('drop policy if exists %I on public.%I', tbl || '_insert_own', tbl);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      tbl || '_insert_own', tbl
    );
    execute format('drop policy if exists %I on public.%I', tbl || '_update_own', tbl);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      tbl || '_update_own', tbl
    );
    execute format('drop policy if exists %I on public.%I', tbl || '_delete_own', tbl);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      tbl || '_delete_own', tbl
    );
  end loop;
end $$;

