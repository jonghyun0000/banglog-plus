import { matchesUsContext } from "../../shared/us-source-scope.js";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import manifest from "../../data/us-housing-law.v1.json" with { type: "json" };
import {
  usCitationSchema,
  type UsCitation,
  type UsGuideInput,
} from "../../shared/us-guide.js";
import type { PostgresRepository } from "../repositories/postgres.js";

const triggers = [
  "habitability",
  "repairNotice",
  "deposit",
  "publicHousing",
] as const;
type Trigger = (typeof triggers)[number];
export interface UsEvidence {
  citation: UsCitation;
  trigger: Trigger;
  externalAllowed: boolean;
}
export function usSourceApprovalDigest(
  source: unknown,
  chunk: unknown,
): string {
  const canonical = JSON.stringify({ source, chunk }, (_key, item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
  return createHash("sha256").update(canonical).digest("hex");
}
interface UsRow {
  source_id: string;
  version: string;
  jurisdiction: string;
  metadata: unknown;
  chunk: unknown;
  external_llm_allowed: boolean;
  approval_sha256: string | null;
  checked_at: Date | string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
}
export function verifiedUsEvidence(
  input: UsGuideInput,
  rows: UsRow[],
  now: number,
): UsEvidence[] {
  const result: UsEvidence[] = [];
  for (const source of manifest.sources) {
    if (!matchesUsContext(source, input)) continue;
    const chunk = manifest.chunks.find(
      (c) => c.sourceId === source.id && c.sourceVersion === source.version,
    );
    const row = rows.find(
      (r) => r.source_id === source.id && r.version === source.version,
    );
    const trigger = triggers.find((t) => t === source.trigger);
    if (
      !chunk ||
      !row ||
      !trigger ||
      row.revoked_at !== null ||
      !(
        new Date(row.checked_at).getTime() <= now &&
        new Date(row.expires_at).getTime() > now
      ) ||
      row.jurisdiction !== source.jurisdiction ||
      source.technicalStatus !== "verified" ||
      source.use !== "general" ||
      source.permissionStatus !== "permitted" ||
      row.approval_sha256 !== usSourceApprovalDigest(source, chunk) ||
      !isDeepStrictEqual(row.metadata, source) ||
      !isDeepStrictEqual(row.chunk, chunk)
    )
      continue;
    const ko = input.language === "ko";
    const citation = usCitationSchema.safeParse({
      id: source.id,
      version: source.version,
      jurisdiction: source.jurisdiction,
      url: source.url,
      title: ko ? source.title : source.titleEn,
      summary: ko ? source.claim : source.claimEn,
      scope: ko ? source.scope : source.scopeEn,
    });
    if (citation.success)
      result.push({
        citation: citation.data,
        trigger,
        externalAllowed: row.external_llm_allowed === true,
      });
  }
  return result;
}
export async function readUsSources(
  repo: PostgresRepository,
  input: UsGuideInput,
): Promise<UsEvidence[]> {
  const ids = manifest.sources
    .filter((source) => matchesUsContext(source, input))
    .map((source) => source.id);
  if (!ids.length) return [];
  const jurisdictions = [
    `US-${input.state}`,
    ...(input.hudHousing === true ? ["US-FED"] : []),
  ];
  const rows = await repo.transaction(
    "",
    async (c) =>
      (
        await c.query<UsRow>(
          `select source_id,version,jurisdiction,metadata,chunk,external_llm_allowed,approval_sha256,checked_at,expires_at,revoked_at
       from banglog_plus.us_legal_sources
      where source_id = any($1::text[]) and jurisdiction = any($2::text[])
        and approval_sha256 is not null and revoked_at is null and checked_at <= now() and expires_at > now()`,
          [ids, jurisdictions],
        )
      ).rows,
  );
  return verifiedUsEvidence(input, rows, Date.now());
}
