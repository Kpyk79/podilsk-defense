-- Arcade leaderboard for «Небо над Подільськом». Apply once to a fresh Supabase project.
-- Anyone may read the table; writes go only through submit_score(), which checks the numbers.
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 20),
  score integer not null check (score >= 0),
  wave integer not null check (wave between 1 and 1000),
  kills integer not null check (kills >= 0),
  created_at timestamptz not null default now()
);
create index if not exists scores_score_idx on public.scores (score desc);

alter table public.scores enable row level security;
drop policy if exists "scores are public" on public.scores;
create policy "scores are public" on public.scores for select to anon, authenticated using (true);
revoke insert, update, delete on public.scores from anon, authenticated;

-- A score the game could not have produced is refused: a kill is worth at most 220 x combo 5, a wave at most
-- the calm bonus plus 100 per wave number; at most 300 attackers a wave. Five tries per name per 10 minutes.
create or replace function public.submit_score(p_name text, p_score integer, p_wave integer, p_kills integer)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  new_id bigint;
begin
  if char_length(clean_name) not between 1 and 20 then raise exception 'bad name'; end if;
  if p_wave is null or p_wave not between 1 and 1000 then raise exception 'bad wave'; end if;
  if p_kills is null or p_kills < 0 or p_kills > p_wave * 300 then raise exception 'bad kills'; end if;
  if p_score is null or p_score < 0 or p_score > p_kills * 1100 + p_wave * (1500 + 100 * p_wave) then raise exception 'bad score'; end if;
  if (select count(*) from scores where name = clean_name and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too many';
  end if;
  insert into scores (name, score, wave, kills) values (clean_name, p_score, p_wave, p_kills) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.submit_score(text, integer, integer, integer) from public;
grant execute on function public.submit_score(text, integer, integer, integer) to anon, authenticated;

-- v2: one result per arcade run. start_run() hands out a ticket when a run starts; submit_score() takes it once,
-- and only if the run lasted at least 5 s a wave. Only the anon role may call either function.
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  used boolean not null default false
);
alter table public.runs enable row level security;
revoke all on public.runs from anon, authenticated;

create or replace function public.start_run()
returns uuid language sql security definer set search_path = public as $$
  with gone as (delete from runs where started_at < now() - interval '2 days')
  insert into runs default values returning id;
$$;

drop function if exists public.submit_score(text, integer, integer, integer);
create or replace function public.submit_score(p_run uuid, p_name text, p_score integer, p_wave integer, p_kills integer)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  clean_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  started timestamptz;
  new_id bigint;
begin
  if char_length(clean_name) not between 1 and 20 then raise exception 'bad name'; end if;
  if p_wave is null or p_wave not between 1 and 1000 then raise exception 'bad wave'; end if;
  if p_kills is null or p_kills < 0 or p_kills > p_wave * 300 then raise exception 'bad kills'; end if;
  if p_score is null or p_score < 0 or p_score > p_kills * 1100 + p_wave * (1500 + 100 * p_wave) then raise exception 'bad score'; end if;
  update runs set used = true where id = p_run and not used returning started_at into started;
  if started is null then raise exception 'bad run'; end if;
  if now() - started < make_interval(secs => p_wave * 5) then raise exception 'too fast'; end if;
  if (select count(*) from scores where name = clean_name and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too many';
  end if;
  insert into scores (name, score, wave, kills) values (clean_name, p_score, p_wave, p_kills) returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.start_run() from public, authenticated;
revoke all on function public.submit_score(uuid, text, integer, integer, integer) from public, authenticated;
grant execute on function public.start_run() to anon;
grant execute on function public.submit_score(uuid, text, integer, integer, integer) to anon;
