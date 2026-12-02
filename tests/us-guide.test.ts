import { describe, expect, it, vi } from "vitest";
import manifest from "../data/us-housing-law.v1.json" with { type: "json" };
import { createApp } from "../server/routes/app";
import { loadConfig } from "../server/config";
import { makeUsGuide } from "../server/routes/us-guide";
import {
  usSourceApprovalDigest,
  verifiedUsEvidence,
} from "../server/sources/us-housing";
import {
  basicUsGuide,
  usGuideInputSchema,
  usGuideResultSchema,
  type UsGuideInput,
} from "../shared/us-guide";

const input: UsGuideInput = {
  country: "US",
  state: "CA",
  issue: "plumbing",
  language: "en",
  danger: false,
  contact: "reported",
  hudHousing: false,
  aiConsent: true,
};
const now = Date.parse("2026-12-03T00:00:00Z");
const rows = manifest.sources.map((source) => {
  const chunk = manifest.chunks.find(
    (c) => c.sourceId === source.id && c.sourceVersion === source.version,
  )!;
  return {
    source_id: source.id,
    version: source.version,
    jurisdiction: source.jurisdiction,
    metadata: source,
    chunk,
    approval_sha256: usSourceApprovalDigest(source, chunk),
    external_llm_allowed: true,
    checked_at: new Date(now - 1000),
    expires_at: new Date(now + 1000),
    revoked_at: null,
  };
});
const signal = new AbortController().signal;
const read = async (i: UsGuideInput) => verifiedUsEvidence(i, rows, now);
const model = "test-injected";
const deps = () => ({
  read: vi.fn(read),
  plan: vi.fn(async (_: UsGuideInput, actions: { id: string }[]) => [
    "contact",
    actions[2].id,
    "record",
  ]),
  guardedCall: vi.fn(async (_: number, work: () => Promise<string[]>) =>
    work(),
  ),
  model,
});

describe("U.S. public repair guide", () => {
  it("requires an explicit jurisdiction and accepts only enumerated selections", () => {
    for (const state of ["CA", "NY", "DC", "TX", "other", "unknown"])
      expect(usGuideInputSchema.safeParse({ ...input, state }).success).toBe(
        true,
      );
    for (const values of [
      { state: "California" },
      { state: "" },
      { state: undefined },
      { country: "KR" },
      { email: "person@example.com" },
    ])
      expect(
        usGuideInputSchema.safeParse({ ...input, ...values }).success,
      ).toBe(false);
  });
  it("separates California, New York and PHA-covered public housing; USPS and language are independent", async () => {
    const ca = await read(input);
    expect(ca.length).toBeGreaterThan(0);
    expect(ca.every((e) => e.citation.jurisdiction === "US-CA")).toBe(true);
    const ny = await read({ ...input, state: "NY", language: "ko" });
    expect(ny.length).toBeGreaterThan(0);
    expect(
      ny.every(
        (e) =>
          e.citation.jurisdiction === "US-NY" &&
          /[가-힣]/.test(e.citation.summary),
      ),
    ).toBe(true);
    expect(await read({ ...input, state: "TX" })).toEqual([]);
    expect(await read({ ...input, state: "unknown" })).toEqual([]);
    const pha = await read({ ...input, state: "TX", hudHousing: true });
    expect(pha.length).toBeGreaterThan(0);
    expect(
      pha.every(
        (e) =>
          e.trigger === "publicHousing" && e.citation.jurisdiction === "US-FED",
      ),
    ).toBe(true);
    expect(
      (await read({ ...input, issue: "deposit", hudHousing: true })).every(
        (e) => e.trigger === "deposit",
      ),
    ).toBe(true);
    expect(
      (await read({ ...input, contact: "not-yet" })).some(
        (e) => e.trigger === "repairNotice",
      ),
    ).toBe(false);
  });
  it("rejects mismatched approval, altered text, inactive and expired rows", () => {
    for (const diff of [
      { approval_sha256: null },
      { approval_sha256: "wrong" },
      { external_llm_allowed: true, approval_sha256: null },
      { revoked_at: new Date(now) },
      { expires_at: new Date(now) },
      { checked_at: new Date(now + 1) },
      { metadata: {} },
      { chunk: {} },
      { jurisdiction: "US-NY" },
      { version: "old" },
    ]) {
      expect(
        verifiedUsEvidence(
          input,
          rows.map((r) => ({ ...r, ...diff })),
          now,
        ),
      ).toEqual([]);
    }
    expect(usSourceApprovalDigest({ b: 2, a: 1 }, { x: [1, 2] })).toBe(
      usSourceApprovalDigest({ a: 1, b: 2 }, { x: [1, 2] }),
    );
    expect(usSourceApprovalDigest({}, ["x", "y"])).not.toBe(
      usSourceApprovalDigest({}, ["y", "x"]),
    );
  });
  it("keeps the emergency screen ahead of storage, model and quota", async () => {
    const d = deps();
    const result = await makeUsGuide({ ...input, danger: true }, d, signal);
    expect(result.mode).toBe("safety");
    expect(result.steps[0]).toContain("911");
    expect(result.citations).toEqual([]);
    expect(d.read).not.toHaveBeenCalled();
    expect(d.guardedCall).not.toHaveBeenCalled();
  });
  it("uses no provider without consent, current sources and external permission", async () => {
    const d = deps();
    expect(
      (await makeUsGuide({ ...input, aiConsent: false }, d, signal)).mode,
    ).toBe("sources");
    expect(
      (await makeUsGuide({ ...input, state: "unknown" }, d, signal)).mode,
    ).toBe("general");
    d.read.mockImplementation(async (i) =>
      verifiedUsEvidence(
        i,
        rows.map((r) => ({ ...r, external_llm_allowed: false })),
        now,
      ),
    );
    expect((await makeUsGuide(input, d, signal)).mode).toBe("sources");
    expect(d.plan).not.toHaveBeenCalled();
    expect(d.guardedCall).not.toHaveBeenCalled();
  });
  it("returns only matched source versions for validated, budgeted model work, with no cross-jurisdiction fallback", async () => {
    const d = deps();
    const result = await makeUsGuide(input, d, signal);
    expect(result.mode).toBe("live");
    expect(result.model).toBe(model);
    expect(d.guardedCall.mock.calls[0][0]).toBeGreaterThan(600);
    expect(result.citations.length).toBe(1);
    expect(result.stepSourceIds).toEqual([null, result.citations[0].id, null]);
    expect(
      usGuideResultSchema.safeParse({ ...result, state: "NY" }).success,
    ).toBe(false);
    for (const ids of [
      ["record", "contact", "civil-623"],
      ["record", "contact", "record"],
      ["record", "contact"],
      ["record", "us-ny-rpp-235b", "contact"],
    ]) {
      d.plan.mockResolvedValueOnce(ids);
      expect((await makeUsGuide(input, d, signal)).mode).toBe("sources");
    }
    d.guardedCall.mockRejectedValueOnce(new Error("BUDGET_LIMIT"));
    expect((await makeUsGuide(input, d, signal)).mode).toBe("sources");
    expect(d.plan).toHaveBeenCalledTimes(5);
    d.plan.mockRejectedValueOnce(new Error("TIMEOUT"));
    expect((await makeUsGuide(input, d, signal)).mode).toBe("sources");
    d.read.mockRejectedValueOnce(new Error("DB_UNAVAILABLE"));
    expect(await makeUsGuide(input, d, signal)).toEqual({
      ...basicUsGuide(input),
      sourceLookup: "unavailable",
    });
  });
  it("serves the normal route without requiring member or guest accounts", async () => {
    const { app } = createApp({
      config: loadConfig({ AI_MODE: "mock", REPOSITORY: "memory" }),
    });
    try {
      const good = await app.inject({
        method: "POST",
        url: "/api/us/repair-guide",
        payload: input,
      });
      expect(good.statusCode).toBe(200);
      expect(usGuideResultSchema.parse(good.json()).mode).toBe("general");
      expect(good.headers["cache-control"]).toBe("no-store");
      const bad = await app.inject({
        method: "POST",
        url: "/api/us/repair-guide",
        payload: { ...input, state: "not-a-state" },
      });
      expect(bad.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
