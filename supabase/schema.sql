-- nosce friends-and-family round: tables, row-level security, delete function.
-- Visitors (role anon) may only INSERT. Nobody but the project owner can read.

create table if not exists public.participants (
  id              uuid primary key,
  created_at      timestamptz not null default now(),
  consent_version text not null check (char_length(consent_version) <= 40),
  lang            text check (lang in ('de', 'en')),
  age_band        text check (char_length(age_band) <= 20),
  gender          text check (char_length(gender) <= 30),
  app_version     text check (char_length(app_version) <= 60)
);

create table if not exists public.responses (
  id             bigint generated always as identity primary key,
  participant_id uuid not null references public.participants(id) on delete cascade,
  created_at     timestamptz not null default now(),
  measure_id     text not null check (char_length(measure_id) <= 60),
  answers        jsonb not null check (pg_column_size(answers) < 8000),
  item_order     jsonb check (pg_column_size(item_order) < 8000),
  scores         jsonb check (pg_column_size(scores) < 16000),
  n_answered     int check (n_answered between 0 and 500),
  app_version    text check (char_length(app_version) <= 60)
);

create table if not exists public.feedback (
  id             bigint generated always as identity primary key,
  participant_id uuid not null references public.participants(id) on delete cascade,
  created_at     timestamptz not null default now(),
  rating         int check (rating between 1 and 5),
  message        text check (char_length(message) <= 4000),
  context        text check (char_length(context) <= 120)
);

create index if not exists responses_participant_idx on public.responses (participant_id);
create index if not exists feedback_participant_idx on public.feedback (participant_id);

alter table public.participants enable row level security;
alter table public.responses    enable row level security;
alter table public.feedback     enable row level security;

-- Table privileges: anon can insert, nothing else.
revoke all on public.participants, public.responses, public.feedback from anon, authenticated;
grant insert on public.participants, public.responses, public.feedback to anon;

drop policy if exists "anon insert" on public.participants;
drop policy if exists "anon insert" on public.responses;
drop policy if exists "anon insert" on public.feedback;
create policy "anon insert" on public.participants for insert to anon with check (true);
create policy "anon insert" on public.responses    for insert to anon with check (true);
create policy "anon insert" on public.feedback     for insert to anon with check (true);

-- Withdrawal: whoever holds the random participant id can delete that participant's data.
create or replace function public.delete_my_data(pid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.participants where id = pid;  -- cascades to responses and feedback
$$;
revoke all on function public.delete_my_data(uuid) from public;
grant execute on function public.delete_my_data(uuid) to anon;

-- Convenience view for analysis (owner only; not granted to anon).
create or replace view public.responses_wide with (security_invoker = true) as
  select r.*, p.lang, p.age_band, p.gender
  from public.responses r join public.participants p on p.id = r.participant_id;
revoke all on public.responses_wide from anon, authenticated;
