create table public.within_walks (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid unique not null default gen_random_uuid(),
  depth smallint not null default 0 check (depth in (0, 1)),
  encountered boolean not null default false,
  paused boolean not null default false check (not paused or encountered),
  returned boolean not null default false check (not returned or paused),
  finished boolean not null default false check (not finished or depth = 1),
  cue text not null default 'unchanged' check (cue in ('unchanged', 'bell_farther')),
  vignette text not null default '' check (char_length(vignette) <= 140),
  source text not null default 'scripted' check (source in ('scripted', 'agent')),
  agent_started boolean not null default false,
  check (cue <> 'bell_farther' or (depth = 1 and returned))
);

alter table public.within_walks enable row level security;
revoke all on public.within_walks from anon, authenticated;
grant select, delete on public.within_walks to authenticated;
grant insert (depth, encountered, paused, returned, finished)
  on public.within_walks to authenticated;
grant update (depth, encountered, paused, returned, finished)
  on public.within_walks to authenticated;
grant all on public.within_walks to service_role;

create policy "walk owner" on public.within_walks for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.within_story_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.depth := greatest(old.depth, new.depth);
    new.encountered := old.encountered or new.encountered;
    new.paused := old.paused or new.paused;
    new.returned := old.returned or new.returned;
    new.finished := old.finished or new.finished;
  end if;
  if new.depth = 1 and new.source = 'scripted' then
    if new.returned then
      new.cue := 'bell_farther';
      new.vignette := 'This time, the bell answered from the far end of the block.';
    else
      new.cue := 'unchanged';
      new.vignette := 'On this block, the lamp by the bell had gone out.';
    end if;
  end if;
  return new;
end;
$$;

create trigger within_story_defaults before insert or update on public.within_walks
  for each row execute function public.within_story_defaults();

-- Serialized LangGraph checkpoints are service-only and are erased with the walk.
create table public.within_agent_checkpoints (
  session_id uuid primary key references public.within_walks(session_id) on delete cascade,
  snapshot jsonb not null
);
alter table public.within_agent_checkpoints enable row level security;
revoke all on public.within_agent_checkpoints from anon, authenticated;
grant all on public.within_agent_checkpoints to service_role;
