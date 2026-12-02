import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import approval from "../../data/official-judgments.v1.approval.json" with { type: "json" };
import manifest from "../../data/official-judgments.v1.json" with { type: "json" };
import { sourceSchema } from "../../shared/schema.js";

export const caseDatasetVersion = manifest.version;
export const caseSources = manifest.sources.map((source) =>
  sourceSchema.parse(source),
);
export const caseChunks = structuredClone(manifest.chunks);

// The owner authorized this exact release. Updating the data alone cannot authorize it.
const digest = createHash("sha256")
  .update(JSON.stringify(manifest))
  .digest("hex");
const authorized =
  approval.approvalType === "administrator_single" &&
  approval.administratorId === "project-owner-jonghyun" &&
  approval.approvedUse === "public_general_and_external_gpt" &&
  approval.datasetVersion === caseDatasetVersion &&
  approval.sha256 === digest;

export function isVerifiedCaseRow(row: Record<string, unknown>): boolean {
  if (!authorized || row.dataset_version !== caseDatasetVersion) return false;
  const chunk = manifest.chunks.find((item) => item.id === row.id);
  if (!chunk) return false;
  const source = manifest.sources.find((item) => item.id === chunk.sourceId);
  return (
    !!source &&
    row.source_id === source.id &&
    row.source_version === source.version &&
    row.claim_id === chunk.claimId &&
    row.claim === chunk.claim &&
    row.content === chunk.text &&
    isDeepStrictEqual(row.issues, chunk.issues) &&
    isDeepStrictEqual(row.keywords, chunk.keywords) &&
    isDeepStrictEqual(row.observations, chunk.observations) &&
    isDeepStrictEqual(row.source, source) &&
    row.technical_status === "verified" &&
    row.human_legal_review === "pending" &&
    row.use_scope === "general"
  );
}
