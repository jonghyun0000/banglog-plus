import { describe, expect, it, vi } from "vitest";
import manifest from "../data/us-housing-law.v1.json" with { type: "json" };
import { createApp } from "../server/routes/app";
import { loadConfig } from "../server/config";
import {
  makeUsGuide,
  plannerActions,
  plannerPayload,
} from "../server/routes/us-guide";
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
import { knownCaFirstAction } from "../shared/ca-repair";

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
      { scenario: "my sink at 11 Example Street" },
      { priceUsd: 100 },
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

  it.each([
    ["plumbing", "single-sink", "practical-1", "en"],
    ["plumbing", "multi-backup", "practical-2", "ko"],
    ["electrical", "replaceable-bulb", "practical-1", "ko"],
    ["electrical", "fixture-check", "practical-2", "en"],
  ] as const)(
    "uses a validated first action for %s / %s",
    async (issue, scenario, id, language) => {
      const caseInput = { ...input, issue, scenario, language };
      const d = deps();
      const [source] = await read(caseInput);
      d.plan.mockResolvedValueOnce([
        id,
        "contact",
        source.citation.id,
        "record",
      ]);
      const result = await makeUsGuide(caseInput, d, signal);
      expect(result).toMatchObject({
        mode: "live",
        firstActionScenario: scenario,
        stepSourceIds: [null, null, source.citation.id, null],
      });
      expect(result.steps[0]).toBe(knownCaFirstAction(scenario, language));
      const wrongMarker =
        scenario === "single-sink" ? "multi-backup" : "single-sink";
      expect(
        usGuideResultSchema.safeParse({
          ...result,
          firstActionScenario: wrongMarker,
        }).success,
      ).toBe(false);
      expect(
        usGuideResultSchema.safeParse({
          ...result,
          model: undefined,
          mode: "sources",
        }).success,
      ).toBe(false);
    },
  );

  it("changes only the selected symptom in the external payload and excludes local-only material", async () => {
    const evidence = await read(input);
    const [permitted, ...privateEvidence] = evidence;
    const gated = [
      permitted,
      ...privateEvidence.map((e) => ({ ...e, externalAllowed: false })),
    ];
    const actions = plannerActions(input, gated, true);
    const control = JSON.parse(plannerPayload(input, actions));
    expect(Object.keys(control).sort()).toEqual([
      "actions",
      "contact",
      "issue",
      "language",
      "phaPublicHousing",
      "state",
    ]);
    expect(actions.map((a) => a.id)).toEqual([
      "record",
      "contact",
      permitted.citation.id,
      "practical-1",
      "practical-2",
    ]);
    for (const scenario of ["single-sink", "multi-backup"] as const) {
      const caseInput = { ...input, scenario };
      const choices = plannerActions(caseInput, gated, true);
      expect(choices).toEqual(actions);
      expect(JSON.parse(plannerPayload(caseInput, choices))).toEqual({
        ...control,
        scenario,
      });
    }
    expect(Object.keys(control.actions.at(-1)).sort()).toEqual(["id", "text"]);
    expect(Object.keys(control.actions[2]).sort()).toEqual([
      "id",
      "jurisdiction",
      "scope",
      "sourceId",
      "summary",
      "text",
    ]);
  });

  it("keeps local steps after incorrect, mixed, ungrounded or failed case selections", async () => {
    const caseInput: UsGuideInput = { ...input, scenario: "single-sink" };
    const d = deps();
    const [source] = await read(caseInput);
    const local = await makeUsGuide(
      { ...caseInput, aiConsent: false },
      d,
      signal,
    );
    for (const ids of [
      ["practical-2", "record", "contact", source.citation.id],
      ["record", "practical-1", "contact", source.citation.id],
      ["practical-1", "record", "contact", source.citation.id, "practical-2"],
      ["practical-1", "record", "contact"],
      ["practical-1", "contact", source.citation.id],
      ["practical-1", "record", "contact", "unverified-source"],
      ["practical-1", "record", "contact", source.citation.id, "record"],
    ]) {
      d.plan.mockResolvedValueOnce(ids);
      expect(await makeUsGuide(caseInput, d, signal)).toEqual(local);
    }
    d.plan.mockRejectedValueOnce(new Error("TIMEOUT"));
    expect(await makeUsGuide(caseInput, d, signal)).toEqual(local);
    d.guardedCall.mockRejectedValueOnce(new Error("BUDGET_LIMIT"));
    expect(await makeUsGuide(caseInput, d, signal)).toEqual(local);
  });

  it("keeps the legacy planner for unknown symptoms, mismatched categories and other states", async () => {
    const d = deps();
    for (const values of [
      { scenario: undefined },
      { scenario: "unsure" },
      { scenario: "fixture-check" },
      { scenario: "single-sink", state: "NY" },
      { scenario: "single-sink", issue: "heat" },
    ] as const) {
      const result = await makeUsGuide({ ...input, ...values }, d, signal);
      expect(result.mode).toBe("live");
      expect(result.firstActionScenario).toBeUndefined();
      const [sent, actions] = d.plan.mock.calls.at(-1)!;
      expect(sent.scenario).toBeUndefined();
      expect(actions.map((action) => action.id).join(" ")).not.toContain(
        "practical-",
      );
    }
  });

  it("falls back on the mixed bulb and fixture plan observed in the paired model evaluation", async () => {
    const caseInput: UsGuideInput = {
      ...input,
      issue: "electrical",
      scenario: "fixture-check",
      contact: "not-yet",
    };
    const d = deps();
    d.plan.mockResolvedValueOnce([
      "practical-1",
      "record",
      "contact",
      "practical-2",
      "us-ca-civ-1941-1",
    ]);
    const local = await makeUsGuide(
      { ...caseInput, aiConsent: false },
      d,
      signal,
    );
    expect(await makeUsGuide(caseInput, d, signal)).toEqual(local);
    expect(d.plan).toHaveBeenCalledOnce();
  });

  it("requires consent and current externally permitted California evidence for a known case", async () => {
    const d = deps();
    const caseInput: UsGuideInput = {
      ...input,
      scenario: "multi-backup",
      hudHousing: true,
    };
    await makeUsGuide({ ...caseInput, aiConsent: false }, d, signal);
    expect(
      (await makeUsGuide({ ...caseInput, danger: true }, d, signal)).mode,
    ).toBe("safety");
    d.read.mockImplementationOnce(async (i) =>
      (await read(i)).map((e) => ({
        ...e,
        externalAllowed: e.citation.jurisdiction === "US-FED",
      })),
    );
    expect((await makeUsGuide(caseInput, d, signal)).mode).toBe("sources");
    d.read.mockResolvedValueOnce([]);
    expect((await makeUsGuide(caseInput, d, signal)).mode).toBe("general");
    d.read.mockRejectedValueOnce(new Error("DB_UNAVAILABLE"));
    expect((await makeUsGuide(caseInput, d, signal)).sourceLookup).toBe(
      "unavailable",
    );
    expect(d.plan).not.toHaveBeenCalled();
    expect(d.guardedCall).not.toHaveBeenCalled();
  });
});
