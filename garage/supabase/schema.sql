create table if not exists public.garages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  build jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.garages enable row level security;
create policy "Own garage" on public.garages for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.garages to authenticated;

create table if not exists public.leaderboard (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null check (track in ('neon','dock','redline')),
  milliseconds integer not null check (milliseconds between 5000 and 180000),
  driver text not null check (char_length(driver) between 1 and 24),
  created_at timestamptz not null default now()
);
create index if not exists leaderboard_track_time on public.leaderboard(track,milliseconds);
alter table public.leaderboard enable row level security;
create policy "Read times" on public.leaderboard for select to anon, authenticated using (true);
create policy "Submit own time" on public.leaderboard for insert to authenticated with check (auth.uid() = user_id);
grant select on public.leaderboard to anon, authenticated;
grant insert on public.leaderboard to authenticated;
