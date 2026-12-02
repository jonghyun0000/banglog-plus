import approval from "../data/us-housing-law.v1.approval.json" with { type: "json" };
import { usSourceApprovalDigest } from "../server/sources/us-housing.js";
import manifest from "../data/us-housing-law.v1.json" with { type: "json" };

// Import verified source snapshots into review. Approval and external use are
// separate administrator decisions; re-importing never changes either one.
export function usLegalSeedSql(): string {
  const records = manifest.sources.map((source) => {
    const chunks = manifest.chunks.filter(
      (chunk) =>
        chunk.sourceId === source.id && chunk.sourceVersion === source.version,
    );
    if (
      chunks.length !== 1 ||
      source.technicalStatus !== "verified" ||
      source.permissionStatus !== "permitted"
    )
      throw new Error("US_LEGAL_SOURCE_INVALID");
    return { source, chunk: chunks[0] };
  });
  if (records.length !== manifest.chunks.length)
    throw new Error("US_LEGAL_CHUNK_MISMATCH");
  const rows = JSON.stringify(records).replaceAll("'", "''");
  return `
create temp table us_review_seed on commit drop as
  select entry->'source' as s, entry->'chunk' as c from jsonb_array_elements('${rows}'::jsonb) entry;
insert into banglog_plus.us_legal_sources(source_id,version,jurisdiction,metadata,chunk,checked_at,expires_at)
  select s->>'id', s->>'version', s->>'jurisdiction', s, c,
    (s->>'checkedAt')::date at time zone 'UTC',
    ((s->>'checkedAt')::date + 90) at time zone 'UTC' from pg_temp.us_review_seed
  on conflict(source_id,version) do nothing;
do $verify$
begin
  if exists (select 1 from pg_temp.us_review_seed r
    left join banglog_plus.us_legal_sources v on (v.source_id,v.version)=(r.s->>'id',r.s->>'version')
    where (v.metadata,v.chunk) is distinct from (r.s,r.c))
  then raise exception 'US_LEGAL_VERSION_CONFLICT'; end if;
end $verify$;`;
}

// A release applies only the versions whose bilingual wording the administrator approved.
// Existing grants are left untouched, including subsequent opt-outs and revocations.
export function usLegalApprovalSql(): string {
  if (
    approval.datasetVersion !== manifest.version ||
    approval.approvalType !== "administrator_single" ||
    approval.approvedUse !== "public_display_and_opt_in_external_ai" ||
    !approval.versions.length
  )
    throw new Error("US_LEGAL_APPROVAL_INVALID");
  const grants = approval.versions.map((a) => {
    const source = manifest.sources.find(
      (s) => s.id === a.sourceId && s.version === a.version,
    );
    const chunk = manifest.chunks.find(
      (c) => c.sourceId === a.sourceId && c.sourceVersion === a.version,
    );
    if (!source || !chunk || usSourceApprovalDigest(source, chunk) !== a.sha256)
      throw new Error("US_LEGAL_APPROVAL_MISMATCH");
    return a;
  });
  const rows = JSON.stringify(grants).replaceAll("'", "''");
  return `
update banglog_plus.us_legal_sources v
set approval_sha256=a->>'sha256', external_llm_allowed=true
from jsonb_array_elements('${rows}'::jsonb) a
where (v.source_id,v.version)=(a->>'sourceId',a->>'version')
  and v.approval_sha256 is null and v.revoked_at is null and v.checked_at <= now() and v.expires_at > now();`;
}
