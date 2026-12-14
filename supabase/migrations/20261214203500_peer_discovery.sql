alter table public.hualy_assessments add column comparison_started_at timestamptz, add column comparison_finished boolean not null default false;
create table public.hualy_peer_samples (
  market text not null,
  host text not null,
  brand text not null,
  observed timestamptz not null default now(),
  x smallint not null check (x between 0 and 100),
  y smallint not null check (y between 0 and 100),
  score smallint not null check (score between 0 and 100),
  primary key (market, host)
);
create index hualy_peer_recent on public.hualy_peer_samples(market, observed desc);
alter table public.hualy_peer_samples enable row level security;
revoke all on public.hualy_peer_samples from public, anon, authenticated;
grant select, insert, update on public.hualy_peer_samples to service_role;
