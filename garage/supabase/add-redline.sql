alter table public.leaderboard drop constraint if exists leaderboard_track_check;
alter table public.leaderboard add constraint leaderboard_track_check
  check (track in ('neon','dock','redline'));
