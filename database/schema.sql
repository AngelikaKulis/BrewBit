begin;
create table if not exists public.brew_scores (
  game_id uuid primary key default gen_random_uuid(),
  player text not null check (player ~ '^[ -~]+$' and position('|' in player)=0),
  score bigint not null check (score between -9007199254740991 and 9007199254740991),
  played_at timestamptz not null default now(),
  check (length(player)+1+length(score::text)<=19)
);
alter table public.brew_scores enable row level security;
revoke all on public.brew_scores from public, anon, authenticated;
grant select,insert on public.brew_scores to service_role;
create or replace view public.brew_ranking with (security_invoker=true) as
select player, max(score) as score, count(*) as games
from public.brew_scores group by player;
revoke all on public.brew_ranking from public, anon, authenticated;
grant select on public.brew_ranking to service_role;
commit;

create or replace view public.brew_history
with (security_invoker = true) as
select
    row_number() over (
        order by played_at, game_id
    ) as game_number,
    player,
    score,
    to_char(
        played_at at time zone 'Europe/Warsaw',
        'DD.MM.YYYY HH24:MI:SS'
    ) as played_at
from public.brew_scores
order by game_number;

revoke all on public.brew_history
from public, anon, authenticated;

grant select on public.brew_history
to service_role;
