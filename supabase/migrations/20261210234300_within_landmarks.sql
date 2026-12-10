create table public.within_landmark_visits (
  session_id uuid not null references public.within_walks(session_id) on delete cascade,
  landmark_id text not null check (landmark_id in (
    'cn-tower','union-station','city-hall','high-park','fort-york','scarborough-bluffs',
    'eiffel-tower','arc-de-triomphe','louvre','notre-dame'
  )),
  visits smallint not null default 1 check (visits between 1 and 3),
  last_fact smallint check (last_fact between 0 and 1),
  primary key(session_id,landmark_id)
);

alter table public.within_landmark_visits enable row level security;
revoke all on public.within_landmark_visits from anon, authenticated;
grant all on public.within_landmark_visits to service_role;

create function public.within_visit_landmark(walk uuid, landmark text)
returns table(visits smallint, last_fact smallint)
language sql security invoker set search_path = '' as $$
  insert into public.within_landmark_visits(session_id,landmark_id)
  values (walk,landmark)
  on conflict(session_id,landmark_id) do update
    set visits=least(public.within_landmark_visits.visits + 1, 3)
  returning within_landmark_visits.visits,within_landmark_visits.last_fact;
$$;

revoke all on function public.within_visit_landmark(uuid,text) from public, anon, authenticated;
grant execute on function public.within_visit_landmark(uuid,text) to service_role;
