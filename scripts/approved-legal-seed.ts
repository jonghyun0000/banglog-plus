import statutes from "../data/official-statutes.v3.json" with { type: "json" };
import judgments from "../data/official-judgments.v1.json" with { type: "json" };

import { isVerifiedCaseRow } from "../server/sources/cases.js";
import { isVerifiedOfficialRow } from "../server/sources/official.js";

// Input is the reviewed, version-controlled manifest. Each statement either
// appends a new version or checks an identical existing version. A repeat run
// cannot change a permission decision, a historical citation, or a user record.
export function approvedLegalSeedSql(): string {
  const rows = [statutes, judgments].flatMap((manifest) =>
    manifest.chunks.map((chunk) => {
      const source = manifest.sources.find((s) => s.id === chunk.sourceId);
      if (!source || source.version !== chunk.sourceVersion)
        throw new Error("LEGAL_MANIFEST_SOURCE_MISMATCH");
      const verify =
        manifest === statutes ? isVerifiedOfficialRow : isVerifiedCaseRow;
      if (
        !verify({
          id: chunk.id,
          dataset_version: manifest.version,
          source_id: source.id,
          source_version: source.version,
          claim_id: chunk.claimId,
          claim: chunk.claim,
          content: chunk.text,
          issues: chunk.issues,
          keywords: chunk.keywords,
          observations: chunk.observations,
          source,
          technical_status: source.technicalStatus,
          human_legal_review: source.humanLegalReview,
          use_scope: source.use,
        })
      )
        throw new Error("LEGAL_MANIFEST_APPROVAL_MISMATCH");
      return { dataset: manifest.version, source, chunk };
    }),
  );
  const json = JSON.stringify(rows).replaceAll("'", "''");
  return `
create temp table banglog_reviewed_seed on commit drop as
select r->>'dataset' as dataset, r->'source' as s, r->'chunk' as k
from jsonb_array_elements('${json}'::jsonb) r;

insert into banglog_plus.legal_sources(id,title,institution,url)
 select s->>'id',s->>'title',s->>'institution',s->>'url' from pg_temp.banglog_reviewed_seed
 on conflict(id) do nothing;
insert into banglog_plus.legal_source_versions(source_id,version,location,checked_at,effective_date,technical_status,human_legal_review,use_scope,metadata)
 select s->>'id',s->>'version',s->>'location',(s->>'checkedAt')::date,(s->>'effectiveDate')::date,s->>'technicalStatus',s->>'humanLegalReview',s->>'use',s
 from pg_temp.banglog_reviewed_seed on conflict(source_id,version) do nothing;
insert into banglog_plus.knowledge_chunks(id,dataset_version,source_id,source_version,claim_id,claim,content,issues,keywords,observations)
 select k->>'id',dataset,s->>'id',s->>'version',k->>'claimId',k->>'claim',k->>'text',
 array(select jsonb_array_elements_text(k->'issues')),array(select jsonb_array_elements_text(k->'keywords')),array(select jsonb_array_elements_text(k->'observations'))
 from pg_temp.banglog_reviewed_seed on conflict(id,dataset_version) do nothing;
do $verify$
begin
 if exists (
  select 1 from pg_temp.banglog_reviewed_seed r
  left join banglog_plus.legal_source_versions v on (v.source_id,v.version)=(s->>'id',s->>'version')
  left join banglog_plus.knowledge_chunks c on (c.id,c.dataset_version)=(k->>'id',dataset)
  where (v.metadata,v.technical_status,v.human_legal_review,v.use_scope,v.location,v.checked_at,v.effective_date)
     is distinct from (s,s->>'technicalStatus',s->>'humanLegalReview',s->>'use',s->>'location',(s->>'checkedAt')::date,(s->>'effectiveDate')::date)
    or (c.source_id,c.source_version,c.claim_id,c.claim,c.content,to_jsonb(c.issues),to_jsonb(c.keywords),to_jsonb(c.observations))
     is distinct from (s->>'id',s->>'version',k->>'claimId',k->>'claim',k->>'text',k->'issues',k->'keywords',k->'observations')
 ) then raise exception 'LEGAL_KNOWLEDGE_VERSION_CONFLICT'; end if;
end $verify$;
insert into banglog_plus.source_permissions(source_id,source_version,external_llm_allowed,permission_evidence_url,reviewed_by,checked_at,expires_at)
 select s->>'id',s->>'version',true,s->'reviewEvidence'->>'permissionEvidenceUrl',
 'project administrator / official text comparison / general guidance only',
 (s->>'checkedAt')::date at time zone 'UTC', ((s->>'checkedAt')::date + 90) at time zone 'UTC'
 from pg_temp.banglog_reviewed_seed on conflict(source_id,source_version) do nothing;`;
}
