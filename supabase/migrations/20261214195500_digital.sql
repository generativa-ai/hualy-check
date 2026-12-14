alter table public.hualy_assessments
  add column digital jsonb,
  add column digital_share uuid unique,
  add column referral uuid references public.hualy_assessments(digital_share) on delete set null;
create index hualy_referral_idx on public.hualy_assessments(referral) where referral is not null;

create table public.hualy_benchmarks (
  host text primary key,
  observed date not null,
  sector text not null,
  country text not null,
  model text not null,
  x smallint not null check(x between 0 and 100),
  y smallint not null check(y between 0 and 100),
  score smallint not null check(score between 0 and 100),
  version smallint not null default 1
);
create index hualy_benchmark_cohort on public.hualy_benchmarks(sector,model,version,observed desc);
create table public.hualy_events (
  assessment_id uuid not null references public.hualy_assessments on delete cascade,
  event text not null check(event in ('png','pdf','linkedin','x','whatsapp','copy','interview')),
  created_at timestamptz not null default now(),
  primary key(assessment_id,event)
);
alter table public.hualy_benchmarks enable row level security;
alter table public.hualy_events enable row level security;
revoke all on public.hualy_benchmarks, public.hualy_events from public, anon, authenticated;
grant select,insert,update on public.hualy_benchmarks, public.hualy_events to service_role;
