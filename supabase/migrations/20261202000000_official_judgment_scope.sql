-- Bounded summaries of official judgments share the general-information tier.
-- Public expert guidance continues to require an approved human legal review.
alter table banglog_plus.legal_source_versions drop constraint if exists official_general_scope_check;
alter table banglog_plus.legal_source_versions add constraint official_general_scope_check check (
 use_scope <> 'general' or (
   technical_status = 'verified' and human_legal_review = 'pending'
   and coalesce(metadata->>'reviewBasis', '') in ('official_statute','official_judgment')
   and coalesce(metadata->>'use', '') = 'general'
   and coalesce(metadata->'reviewEvidence'->>'reviewerType', '') = 'ai_source_comparison'
   and coalesce(metadata->'reviewEvidence'->>'originalSha256', '') ~ '^[a-f0-9]{64}$'
   and (metadata->>'reviewBasis' <> 'official_judgment' or (
     coalesce(metadata->>'id','') = source_id and coalesce(metadata->>'version','') = version
     and coalesce(metadata->>'url','') ~ '^https://(www\.)?law\.go\.kr/'
     and coalesce(metadata->'reviewEvidence'->>'permissionEvidenceUrl','') like 'https://%'
     and length(coalesce(metadata->>'scope','')) > 0
   ))
 ));
