import { passesRepairTeamReview } from "./team-review.js";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import manifest from "../../data/official-statutes.v3.json" with { type: "json" };
import { sourceSchema } from "../../shared/schema.js";

export const officialDatasetVersion = manifest.version;
export const officialSources = manifest.sources.map((s) =>
  sourceSchema.parse(s),
);
export const officialChunks = manifest.chunks;
// This is a bounded, source-compared statutory text tier, NOT expert case approval.
// DB permission must ALSO be current and unrevoked (checked in retrieval SQL).
export function isVerifiedOfficialRow(row: Record<string, unknown>): boolean {
  const chunk = officialChunks.find((c) => c.id === row.id);
  const source = manifest.sources.find((s) => s.id === chunk?.sourceId);
  return (
    !!chunk &&
    passesRepairTeamReview(`repair-${chunk.sourceId}`) &&
    !!source &&
    source.version === chunk.sourceVersion &&
    source.reviewEvidence.originalSha256 ===
      createHash("sha256").update(chunk.originalText).digest("hex") &&
    chunk.originalSha256 === source.reviewEvidence.originalSha256 &&
    chunk.text ===
      `[공식 조문 원문] ${chunk.originalText}\n[안내 범위] ${source.scope}` &&
    isDeepStrictEqual(chunk.issues, source.issues) &&
    row.dataset_version === officialDatasetVersion &&
    row.source_id === chunk.sourceId &&
    row.source_version === chunk.sourceVersion &&
    row.claim_id === chunk.claimId &&
    row.claim === chunk.claim &&
    row.content === chunk.text &&
    isDeepStrictEqual(row.source, source) &&
    isDeepStrictEqual(row.issues, chunk.issues) &&
    isDeepStrictEqual(row.keywords, chunk.keywords) &&
    isDeepStrictEqual(row.observations, chunk.observations) &&
    row.technical_status === "verified" &&
    row.human_legal_review === "pending" &&
    row.use_scope === "general"
  );
}
