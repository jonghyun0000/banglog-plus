import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import approval from "../data/official-judgments.v1.approval.json" with { type: "json" };
import manifest from "../data/official-judgments.v1.json" with { type: "json" };
import {
  caseChunks,
  caseDatasetVersion,
  caseSources,
  isVerifiedCaseRow,
} from "../server/sources/cases.js";

function dbRow(chunk: (typeof caseChunks)[number]) {
  return {
    id: chunk.id,
    dataset_version: caseDatasetVersion,
    source_id: chunk.sourceId,
    source_version: chunk.sourceVersion,
    claim_id: chunk.claimId,
    claim: chunk.claim,
    content: chunk.text,
    issues: chunk.issues,
    keywords: chunk.keywords,
    observations: chunk.observations,
    source: caseSources.find((s) => s.id === chunk.sourceId)!,
    technical_status: "verified",
    human_legal_review: "pending",
    use_scope: "general",
  };
}

it("admits only the five owner-authorized general summaries with expert review pending", () => {
  expect(caseSources.map((s) => s.id).sort()).toEqual([
    "2010da89876",
    "2014na13609",
    "2018da291347",
    "2023da249661",
    "94da34692",
  ]);
  expect(caseChunks.map((chunk) => chunk.sourceId).sort()).toEqual(
    caseSources.map((s) => s.id).sort(),
  );
  expect(approval.datasetVersion).toBe(caseDatasetVersion);
  expect(
    createHash("sha256").update(JSON.stringify(manifest)).digest("hex"),
  ).toBe(approval.sha256);
  for (const chunk of caseChunks) {
    const row = dbRow(chunk);
    expect(isVerifiedCaseRow(row)).toBe(true);
    expect(row.source.reviewBasis).toBe("official_judgment");
    expect(row.source.technicalStatus).toBe("verified");
    expect(row.source.humanLegalReview).toBe("pending");
    expect(row.source.use).toBe("general");
    expect(row.source.issues).toEqual(chunk.issues);
    expect(row.source.scope).toBeTruthy();
    expect(chunk.text).toContain(row.source.scope);
    expect(chunk.sourceVersion).toBe(row.source.version);
    expect(chunk.originalSha256).toBe(
      row.source.reviewEvidence?.originalSha256,
    );
    expect(chunk).not.toHaveProperty("originalText");
  }
});

it.each([
  "id",
  "dataset_version",
  "source_id",
  "source_version",
  "claim_id",
  "claim",
  "content",
  "technical_status",
  "human_legal_review",
  "use_scope",
])("rejects altered %s, even with the original source URL", (key) => {
  const row = dbRow(caseChunks[0]);
  expect(isVerifiedCaseRow({ ...row, [key]: "changed" })).toBe(false);
});

it.each(["issues", "observations", "keywords"])(
  "rejects changed retrieval applicability in %s",
  (key) => {
    const row = dbRow(caseChunks[0]);
    expect(isVerifiedCaseRow({ ...row, [key]: ["changed"] })).toBe(false);
  },
);

it("rejects revised metadata, source hashes, and superseded internal versions", () => {
  const row = dbRow(caseChunks[0]);
  expect(
    isVerifiedCaseRow({ ...row, source: { ...row.source, scope: "변경" } }),
  ).toBe(false);
  expect(
    isVerifiedCaseRow({
      ...row,
      source: {
        ...row.source,
        reviewEvidence: {
          ...row.source.reviewEvidence,
          originalSha256: "0".repeat(64),
        },
      },
    }),
  ).toBe(false);
  expect(
    isVerifiedCaseRow({ ...row, source_version: "crosschecked-2026-11-03.v1" }),
  ).toBe(false);
});

it("rejects an edited manifest even when the stored row matches the new text", async () => {
  const modified = structuredClone(manifest);
  modified.chunks[0].claim = "변경된 주장";
  vi.resetModules();
  vi.doMock("../data/official-judgments.v1.json", () => ({
    default: modified,
  }));
  try {
    const changed = await import("../server/sources/cases.js");
    const row = dbRow(changed.caseChunks[0]);
    expect(row.claim).toBe(modified.chunks[0].claim);
    expect(changed.isVerifiedCaseRow(row)).toBe(false);
  } finally {
    vi.doUnmock("../data/official-judgments.v1.json");
    vi.resetModules();
  }
});
