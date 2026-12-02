import { expect, it } from "vitest";
import {
  officialChunks,
  officialSources,
  officialDatasetVersion,
  isVerifiedOfficialRow,
} from "../server/sources/official.js";
const c = officialChunks[0];
const row = {
  id: c.id,
  dataset_version: officialDatasetVersion,
  source_id: c.sourceId,
  source_version: c.sourceVersion,
  claim_id: c.claimId,
  claim: c.claim,
  content: c.text,
  issues: c.issues,
  keywords: c.keywords,
  observations: c.observations,
  source: officialSources[0],
  technical_status: "verified",
  human_legal_review: "pending",
  use_scope: "general",
};
it("official text tier does not pretend to be human legal approval", () => {
  expect(isVerifiedOfficialRow(row)).toBe(true);
  expect(officialSources.every((s) => s.humanLegalReview === "pending")).toBe(
    true,
  );
});
it.each([
  "content",
  "claim",
  "source_version",
  "dataset_version",
  "source_id",
  "claim_id",
  "technical_status",
  "human_legal_review",
  "use_scope",
  "keywords",
  "observations",
])("rejects changed %s before GPT", (key) => {
  expect(isVerifiedOfficialRow({ ...row, [key]: "tampered" })).toBe(false);
});
it("rejects modified metadata, scope and issue applicability", () => {
  expect(
    isVerifiedOfficialRow({
      ...row,
      source: { ...row.source, scope: "무조건 임대인 전액 책임" },
    }),
  ).toBe(false);
  expect(isVerifiedOfficialRow({ ...row, issues: ["mold"] })).toBe(false);
});

it("limits new restoration statutes to their approved scopes", () => {
  expect(officialSources).toHaveLength(10);
  for (const id of ["civil-615", "civil-654"]) {
    const source = officialSources.find((s) => s.id === id)!;
    expect(source.issues).toEqual(["surface", "fixture"]);
    expect(source.humanLegalReview).toBe("pending");
    expect(source.scope).toContain("615");
    expect(source.scope).toContain("654");
  }
  expect(officialSources.some((s) => s.id.includes("adr"))).toBe(false);
});

it("binds every official excerpt to its current edition and administrator-reviewed guidance", () => {
  for (const source of officialSources) {
    const chunk = officialChunks.find((entry) => entry.sourceId === source.id)!;
    const link = new URL(source.url);
    expect(link.searchParams.get("efYd")).toBe(
      source.effectiveDate?.replaceAll("-", ""),
    );
    expect(source.checkedAt).toBe("2026-12-02");
    expect(
      isVerifiedOfficialRow({
        ...row,
        id: chunk.id,
        source_id: source.id,
        source_version: source.version,
        claim_id: chunk.claimId,
        claim: chunk.claim,
        content: chunk.text,
        source,
        issues: chunk.issues,
        keywords: chunk.keywords,
        observations: chunk.observations,
      }),
    ).toBe(true);
  }
});

it("retains the statutory conditions for use, common-part costs and mediation", () => {
  const byId = (id: string) =>
    officialChunks.find((entry) => entry.sourceId === id)!;
  expect(byId("civil-624").claim).toContain("보존");
  expect(byId("civil-627").claim).toContain("과실 없이");
  expect(byId("civil-627").claim).toContain("남은 공간");
  expect(byId("housing-14").originalText).toContain("3. 보증금");
  expect(byId("housing-14").originalText).toContain("4. 임차주택");
  expect(byId("building-16").claim).toContain("규약");
  expect(byId("building-17").claim).toContain("공유자");
});
