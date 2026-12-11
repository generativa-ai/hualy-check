create function public.hualy_request_promo(p_assessment uuid, p_lead jsonb)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.hualy_assessments as assessment
  where assessment.id = p_assessment
    and assessment.phase = 'done'
    and assessment.report #>> '{match,level}' = 'Alta'
  for update;

  if not found then
    return 'ineligible';
  end if;

  if p_lead is null then
    perform 1 from public.hualy_leads where assessment_id = p_assessment for update;
    if not found then
      return 'lead_required';
    end if;
  else
    insert into public.hualy_leads
      (assessment_id, name, email, company, whatsapp, commercial_consent, consent_at)
    values
      (p_assessment, p_lead->>'name', p_lead->>'email', p_lead->>'company',
        p_lead->>'whatsapp', (p_lead->>'commercial_consent')::boolean,
        (p_lead->>'consent_at')::timestamptz)
    on conflict (assessment_id) do update
    set name = excluded.name, email = excluded.email, company = excluded.company,
      whatsapp = excluded.whatsapp, commercial_consent = excluded.commercial_consent,
      consent_at = excluded.consent_at;
  end if;

  update public.hualy_assessments set promo_interest = true where id = p_assessment;
  return 'saved';
end;
$$;

revoke all on function public.hualy_request_promo(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.hualy_request_promo(uuid,jsonb) to service_role;
