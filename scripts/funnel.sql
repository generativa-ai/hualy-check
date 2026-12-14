-- Unique assessments per day. A share action measures intent, not a confirmed social post.
with events as (
  select assessment_id, bool_or(event in ('linkedin','x','whatsapp','copy')) as shared,
    bool_or(event in ('png','pdf')) as downloaded, bool_or(event='interview') as started
  from public.hualy_events group by assessment_id
)
select a.created_at::date as day, count(*) as visits_started, count(a.digital) as digital_results,
  count(a.digital_share) as links_created, count(*) filter(where e.shared) as share_actions,
  count(*) filter(where e.downloaded) as downloads, count(a.referral) as referred_starts,
  count(*) filter(where e.started or a.answers <> '{}'::jsonb) as interviews,
  count(a.report) as completed, count(l.assessment_id) as leads, count(*) filter(where a.promo_interest) as offers
from public.hualy_assessments a left join events e on e.assessment_id=a.id
left join public.hualy_leads l on l.assessment_id=a.id group by 1 order by 1 desc;
