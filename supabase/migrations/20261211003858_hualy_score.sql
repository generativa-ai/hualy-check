create table public.hualy_assessments (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  url text not null,
  phase text not null default 'new' check (phase in ('new','home','manual','context','interview','done')),
  pages jsonb not null default '[]', missed jsonb not null default '[]', manual jsonb,
  context jsonb, questions jsonb not null default '[]', answers jsonb not null default '{}', report jsonb,
  lease_id uuid, lease_until timestamptz, share_id uuid unique,
  promo_interest boolean not null default false, created_at timestamptz not null default now()
);
create table public.hualy_leads (
  assessment_id uuid primary key references public.hualy_assessments(id) on delete cascade,
  name text not null, email text not null, company text not null, whatsapp text,
  commercial_consent boolean not null default false, consent_at timestamptz,
  consent_version text not null default 'es-1', created_at timestamptz not null default now()
);
create table public.hualy_gateway (id integer primary key check (id=1), fingerprint text not null);
create table public.hualy_rate_limits (bucket text not null, window_start timestamptz not null, hits integer not null, primary key (bucket,window_start));
alter table public.hualy_assessments enable row level security;
alter table public.hualy_leads enable row level security;
alter table public.hualy_gateway enable row level security;
alter table public.hualy_rate_limits enable row level security;
revoke all on public.hualy_assessments,public.hualy_leads,public.hualy_gateway,public.hualy_rate_limits from public,anon,authenticated;
grant select,insert,update,delete on public.hualy_assessments,public.hualy_leads,public.hualy_gateway,public.hualy_rate_limits to service_role;
create function public.hualy_take_limit(p_bucket text,p_limit integer,p_seconds integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare period_start timestamptz; total integer;
begin
  period_start := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds);
  insert into public.hualy_rate_limits as limits(bucket,window_start,hits) values (p_bucket,period_start,1)
  on conflict (bucket,window_start) do update set hits=limits.hits+1 where limits.hits < p_limit
  returning hits into total;
  delete from public.hualy_rate_limits where window_start < now() - interval '2 days';
  return total is not null;
end;
$$;
create index hualy_rate_expiry_idx on public.hualy_rate_limits(window_start);
revoke all on function public.hualy_take_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.hualy_take_limit(text,integer,integer) to service_role;
