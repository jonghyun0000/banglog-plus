import { emptyDetails } from "../shared/questions.js";
import { afterEach, describe, it, expect, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createApp } from "../server/routes/app.js";
import { loadConfig } from "../server/config.js";
import { defaultIntake, consentVersion } from "../shared/schema.js";
import { MemoryRepository } from "../server/repositories/memory.js";
import { MockAnalysisProvider } from "../server/ai/provider.js";
import type {
  AnalysisProvider,
  ProviderResult,
} from "../server/ai/provider.js";
import { AppError } from "../server/domain/errors.js";
import { makeAnalysis } from "../server/domain/analysis.js";
const instances: ReturnType<typeof createApp>[] = [];
function setup(options: Parameters<typeof createApp>[0] = {}) {
  const obj = createApp({ config: loadConfig({}), ...options });
  instances.push(obj);
  return obj;
}
afterEach(async () => {
  await Promise.all(instances.splice(0).map((x) => x.app.close()));
});
async function session(app: ReturnType<typeof createApp>["app"]) {
  const r = await app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: { noticeAccepted: true, consentVersion },
  });
  expect(r.statusCode).toBe(201);
  return { authorization: `Bearer ${r.json().token}` };
}
function deferred() {
  let resolve!: (value: ProviderResult) => void;
  const promise = new Promise<ProviderResult>((r) => {
    resolve = r;
  });
  return { resolve, promise };
}
it("complete flow, idempotency, feedback, events and deletion", async () => {
  const { app, repo } = setup();
  const headers = await session(app);
  const payload = { intake: defaultIntake, idempotencyKey: randomUUID() };
  const first = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload,
  });
  expect(first.statusCode).toBe(200);
  const id = first.json().analysisId;
  const repeat = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload,
  });
  expect(repeat.json().analysisId).toBe(id);
  expect((repo as MemoryRepository).records.size).toBe(1);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/analyses",
        headers,
        payload: {
          ...payload,
          intake: { ...defaultIntake, description: "변경" },
        },
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await app.inject({
        method: "POST",
        url: `/api/analyses/${id}/feedback`,
        headers,
        payload: { helpful: "yes", understood: "yes", errorType: "none" },
      })
    ).statusCode,
  ).toBe(204);
  expect(
    (
      await app.inject({
        method: "POST",
        url: `/api/analyses/${id}/events`,
        headers,
        payload: { event: "copy_success" },
      })
    ).statusCode,
  ).toBe(204);
  expect(
    (await app.inject({ method: "DELETE", url: "/api/session", headers }))
      .statusCode,
  ).toBe(204);
  expect((repo as MemoryRepository).records.size).toBe(0);
  expect((repo as MemoryRepository).metrics.size).toBe(0);
  expect(
    (await app.inject({ method: "GET", url: `/api/analyses/${id}`, headers }))
      .statusCode,
  ).toBe(401);
});
it("other guest cannot read, cancel, mutate, delete or attach feedback", async () => {
  const { app, repo } = setup();
  const a = await session(app),
    b = await session(app);
  const key = randomUUID();
  const r = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers: a,
    payload: { intake: defaultIntake, idempotencyKey: key },
  });
  const id = r.json().analysisId;
  expect(
    (
      await app.inject({
        method: "GET",
        url: `/api/analyses/${id}`,
        headers: b,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await app.inject({
        method: "POST",
        url: `/api/analyses/${id}/feedback`,
        headers: b,
        payload: { helpful: "yes", understood: "yes", errorType: "none" },
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await app.inject({
        method: "PATCH",
        url: `/api/analyses/${id}`,
        headers: b,
        payload: { owner: "attacker" },
      })
    ).statusCode,
  ).toBe(404);
  await app.inject({
    method: "POST",
    url: "/api/analyses/cancel",
    headers: b,
    payload: { idempotencyKey: key },
  });
  await app.inject({ method: "DELETE", url: "/api/session", headers: b });
  expect((repo as MemoryRepository).records.get(id)?.state).toBe("complete");
  expect(
    (await app.inject({ method: "GET", url: `/api/analyses/${id}` }))
      .statusCode,
  ).toBe(401);
});
it("expiry revokes access and cleanup deletes dependencies", async () => {
  let now = 1000;
  const repo = new MemoryRepository(() => now);
  const { app } = setup({ repository: repo });
  const headers = await session(app);
  await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload: { intake: defaultIntake, idempotencyKey: randomUUID() },
  });
  now += 86400001;
  expect(
    (await app.inject({ method: "DELETE", url: "/api/session", headers }))
      .statusCode,
  ).toBe(401);
  expect(await repo.cleanup()).toBe(1);
  expect(repo.records.size).toBe(0);
});
it("a tab still sending the previous notice version is told to reload", async () => {
  const { app } = setup();
  const stale = await app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: { noticeAccepted: true, consentVersion: "2026-12-02.v8" },
  });
  expect(stale.statusCode).toBe(400);
  expect(stale.json().code).toBe("CONSENT_REQUIRED");
  expect(stale.json().message).toContain("새로고침");
  expect(stale.json()).not.toHaveProperty("token");
  expect(consentVersion).not.toBe("2026-12-02.v8");
  await session(app);
});
it("requires notice, rejects forged fields and oversized input", async () => {
  const { app } = setup();
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/sessions",
        payload: { noticeAccepted: false, consentVersion },
      })
    ).statusCode,
  ).toBe(400);
  const headers = await session(app);
  for (const intake of [
    { ...defaultIntake, userId: "fake" },
    { ...defaultIntake, description: "x".repeat(1001) },
  ])
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/analyses",
          headers,
          payload: { intake, idempotencyKey: randomUUID() },
        })
      ).statusCode,
    ).toBe(400);
});
it("limits new sessions and disallowed origins", async () => {
  const { app } = setup();
  for (let i = 0; i < 12; i++) await session(app);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/sessions",
        payload: { noticeAccepted: true, consentVersion },
      })
    ).statusCode,
  ).toBe(429);
  expect(
    (
      await app.inject({
        method: "GET",
        url: "/api/config",
        headers: { origin: "https://untrusted.example" },
      })
    ).statusCode,
  ).toBe(403);
});
const tossOrigins = [
  "https://banglog-plus.apps.tossmini.com",
  "https://banglog-plus.private-apps.tossmini.com",
];
it.each(tossOrigins)(
  "allows configured Toss guest requests from %s",
  async (origin) => {
    const { app } = setup({ config: loadConfig({ ALLOWED_ORIGINS: origin }) });
    const config = await app.inject({
      url: "/api/config",
      headers: { origin },
    });
    expect(config.json().consentVersion).toBe(consentVersion);
    const stale = await app.inject({
      method: "POST",
      url: "/api/sessions",
      headers: { origin },
      payload: { noticeAccepted: true, consentVersion: "retired-version" },
    });
    expect(stale.statusCode).toBe(400);
    expect(stale.json().code).toBe("CONSENT_REQUIRED");
    const id = randomUUID();
    for (const [method, url] of [
      ["GET", "/api/config"],
      ["POST", "/api/sessions"],
      ["POST", "/api/analyses"],
      ["POST", "/api/analyses/cancel"],
      ["POST", `/api/analyses/${id}/feedback`],
      ["POST", `/api/analyses/${id}/events`],
      ["DELETE", "/api/session"],
    ]) {
      const response = await app.inject({
        method: "OPTIONS",
        url,
        headers: {
          origin,
          "access-control-request-method": method,
          "access-control-request-headers": "Authorization,Content-Type",
        },
      });
      expect(response.statusCode).toBe(204);
      expect(response.headers["access-control-allow-origin"]).toBe(origin);
      expect(response.headers["access-control-allow-headers"]).toBe(
        "Authorization,Content-Type",
      );
      expect(response.headers["access-control-allow-methods"]).toBe(method);
      expect(
        response.headers["access-control-allow-credentials"],
      ).toBeUndefined();
      expect(response.headers.vary).toBe("Origin");
    }
    const session = await app.inject({
      method: "POST",
      url: "/api/sessions",
      headers: { origin },
      payload: { noticeAccepted: true, consentVersion },
    });
    expect(session.statusCode).toBe(201);
    expect(session.headers["access-control-allow-origin"]).toBe(origin);
    expect(session.headers["set-cookie"]).toBeUndefined();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: "/api/session",
          headers: { origin },
        })
      ).statusCode,
    ).toBe(401);
    const removed = await app.inject({
      method: "DELETE",
      url: "/api/session",
      headers: { origin, authorization: `Bearer ${session.json().token}` },
    });
    expect(removed.statusCode).toBe(204);
  },
);
it("verifies the guest notice and separate photo consent before reading Toss photos", async () => {
  const origin = tossOrigins[1];
  const readPhoto = vi.fn(async () => ({
    status: "analyzed" as const,
    signs: [],
    count: 1,
  }));
  const { app, repo } = setup({
    config: loadConfig({ ALLOWED_ORIGINS: origin }),
    readPhoto,
  });
  const token = "a".repeat(64);
  await repo.createGuest(
    createHash("sha256").update(token).digest("hex"),
    "retired-version",
  );
  const staleHeaders = { origin, authorization: `Bearer ${token}` };
  const payload = {
    intake: defaultIntake,
    idempotencyKey: randomUUID(),
    photos: { consent: true, images: ["data:image/jpeg;base64,/9j/2Q=="] },
  };
  const stale = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers: staleHeaders,
    payload,
  });
  expect(stale.json().code).toBe("CONSENT_REQUIRED");
  expect(
    (
      await app.inject({
        method: "DELETE",
        url: "/api/session",
        headers: staleHeaders,
      })
    ).statusCode,
  ).toBe(204);
  const headers = { origin, ...(await session(app)) };
  const missing = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload: {
      ...payload,
      photos: { ...payload.photos, consent: false },
    },
  });
  expect(missing.statusCode).toBe(400);
  expect(readPhoto).not.toHaveBeenCalled();
  const accepted = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload,
  });
  expect(accepted.statusCode).toBe(200);
  expect(accepted.json().photoAnalysis.status).toBe("analyzed");
  expect(accepted.body).not.toContain("base64");
  expect(readPhoto).toHaveBeenCalledTimes(1);
});
it("requires an explicitly enabled Toss origin and confines it to Korean guest routes", async () => {
  const { app } = setup();
  expect(
    (
      await app.inject({
        url: "/api/config",
        headers: { origin: tossOrigins[0] },
      })
    ).statusCode,
  ).toBe(403);
  const browser = "https://banglog-plus.vercel.app";
  const { app: enabled } = setup({
    config: loadConfig({
      ALLOWED_ORIGINS: [browser, ...tossOrigins].join(","),
    }),
  });
  for (const url of [
    "/api/admin/session",
    "/api/account/history",
    "/api/cron/cleanup",
    "/api/us/prices",
    "/api/public/dashboard",
  ]) {
    const actual = await enabled.inject({
      url,
      headers: { origin: tossOrigins[0] },
    });
    expect(actual.statusCode).toBe(403);
    expect(actual.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await enabled.inject({
      method: "OPTIONS",
      url,
      headers: {
        origin: tossOrigins[0],
        "access-control-request-method": "GET",
      },
    });
    expect(preflight.statusCode).toBe(403);
  }
  const normal = await enabled.inject({
    method: "OPTIONS",
    url: "/api/admin/login",
    headers: { origin: browser, "access-control-request-method": "POST" },
  });
  expect(normal.statusCode).toBe(204);
  expect(normal.headers["access-control-allow-headers"]).toContain(
    "X-Admin-Request",
  );
});
it("input and response never contain session token; personal data is masked", async () => {
  const { app, repo } = setup();
  const headers = await session(app);
  const r = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload: {
      intake: { ...defaultIntake, description: "010-1234-5678" },
      idempotencyKey: randomUUID(),
    },
  });
  expect(r.body).not.toContain("010-1234-5678");
  expect(r.body).not.toContain(headers.authorization.slice(7));
  expect(
    JSON.stringify([...(repo as MemoryRepository).guests.values()]),
  ).not.toContain(headers.authorization.slice(7));
});
it("safety and scope bypass provider", async () => {
  const provider = new MockAnalysisProvider();
  const spy = vi.spyOn(provider, "analyze");
  const { app } = setup({ provider });
  const headers = await session(app);
  for (const [index, description] of ["가스 냄새", "보증금 반환"].entries())
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/analyses",
          headers,
          payload: {
            intake: { ...defaultIntake, inputVersion: index + 1, description },
            idempotencyKey: randomUUID(),
          },
        })
      ).statusCode,
    ).toBe(200);
  expect(spy).not.toHaveBeenCalled();
});
describe("provider failures remain errors", () => {
  for (const [code, status] of [
    ["PROVIDER_REFUSAL", 422],
    ["PROVIDER_OUTPUT", 502],
    ["PROVIDER_TIMEOUT", 504],
    ["PROVIDER_RATE_LIMIT", 429],
    ["PROVIDER_FAILURE", 502],
  ] as const)
    it(code, async () => {
      const provider: AnalysisProvider = {
        mode: "mock",
        estimate: () => 0,
        analyze: async () => {
          throw new AppError(code, status);
        },
      };
      const { app, repo } = setup({ provider });
      const headers = await session(app);
      const r = await app.inject({
        method: "POST",
        url: "/api/analyses",
        headers,
        payload: { intake: defaultIntake, idempotencyKey: randomUUID() },
      });
      expect(r.statusCode).toBe(status);
      expect(r.json().code).toBe(code);
      expect(
        [...(repo as MemoryRepository).records.values()][0].result,
      ).toBeNull();
    });
});
it("storage failure is not fake success", async () => {
  const repo = new MemoryRepository();
  vi.spyOn(repo, "finish").mockRejectedValue(
    new Error("database secret payload"),
  );
  const { app } = setup({ repository: repo });
  const headers = await session(app);
  const r = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload: { intake: defaultIntake, idempotencyKey: randomUUID() },
  });
  expect(r.statusCode).toBe(503);
  expect(r.body).not.toContain("secret");
});
it("deleted session cannot resurrect with late AI output", async () => {
  const deferredResponse = deferred();
  let started!: () => void;
  const start = new Promise<void>((r) => {
    started = r;
  });
  let aid = "";
  const provider: AnalysisProvider = {
    mode: "mock",
    estimate: () => 0,
    analyze: async (_i, id) => {
      aid = id;
      started();
      return deferredResponse.promise;
    },
  };
  const { app, repo } = setup({ provider });
  const headers = await session(app);
  const pending = app
    .inject({
      method: "POST",
      url: "/api/analyses",
      headers,
      payload: { intake: defaultIntake, idempotencyKey: randomUUID() },
    })
    .then((r) => r);
  await start;
  await app.inject({ method: "DELETE", url: "/api/session", headers });
  deferredResponse.resolve({
    result: makeAnalysis(defaultIntake, aid, "mock", "demo"),
    inputTokens: 0,
    outputTokens: 0,
  });
  expect((await pending).statusCode).toBe(409);
  expect((repo as MemoryRepository).records.size).toBe(0);
});
it("concurrency, duplicate pending request and cancellation are bounded", async () => {
  const d = deferred();
  let started!: () => void;
  const start = new Promise<void>((r) => {
    started = r;
  });
  let id = "";
  const provider: AnalysisProvider = {
    mode: "mock",
    estimate: () => 0,
    analyze: async (_i, aid) => {
      id = aid;
      started();
      return d.promise;
    },
  };
  const { app } = setup({
    provider,
    config: loadConfig({ MAX_CONCURRENT: "1" }),
  });
  const headers = await session(app),
    other = await session(app);
  const payload = { intake: defaultIntake, idempotencyKey: randomUUID() };
  const pending = app
    .inject({ method: "POST", url: "/api/analyses", headers, payload })
    .then((r) => r);
  await start;
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/analyses",
        headers,
        payload,
      })
    ).json().code,
  ).toBe("IN_PROGRESS");
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/analyses",
        headers: other,
        payload: { ...payload, idempotencyKey: randomUUID() },
      })
    ).json().code,
  ).toBe("CONCURRENCY_LIMIT");
  await app.inject({
    method: "POST",
    url: "/api/analyses/cancel",
    headers,
    payload: { idempotencyKey: payload.idempotencyKey },
  });
  d.resolve({
    result: makeAnalysis(defaultIntake, id, "mock", "demo"),
    inputTokens: 0,
    outputTokens: 0,
  });
  expect((await pending).json().code).toBe("CANCELLED");
});
it("budget reservations are atomic and survive uncertain provider failures", async () => {
  const repo = new MemoryRepository();
  const outcomes = await Promise.allSettled(
    Array.from({ length: 8 }, () =>
      repo.reserve(10, 1, { calls: 2, tokens: 20, usd: 2 }),
    ),
  );
  expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(2);
  expect(repo.budget.calls).toBe(2);
});
it("live mode missing configuration cannot silently return a demo", async () => {
  const { app } = setup({ config: loadConfig({ AI_MODE: "live" }) });
  expect((await app.inject("/api/config")).json().ready).toBe(false);
  expect(
    (
      await app.inject({
        method: "POST",
        url: "/api/sessions",
        payload: { noticeAccepted: true, consentVersion },
      })
    ).statusCode,
  ).toBe(503);
});

it("accepts the new repair categories and rejects cross-category symptoms", async () => {
  const { app } = setup();
  const headers = await session(app);
  for (const [index, [issue, observation]] of (
    [
      ["surface", "wall-tear"],
      ["drain", "slow-drain"],
      ["fixture", "washer"],
    ] as const
  ).entries()) {
    const response = await app.inject({
      method: "POST",
      url: "/api/analyses",
      headers,
      payload: {
        intake: {
          ...defaultIntake,
          inputVersion: index + 1,
          issue,
          observation,
        },
        idempotencyKey: randomUUID(),
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().costResponsibility.direction).toBe("undetermined");
  }
  const invalid = await app.inject({
    method: "POST",
    url: "/api/analyses",
    headers,
    payload: {
      intake: {
        ...defaultIntake,
        issue: "drain",
        observation: "fridge",
        inputVersion: 4,
      },
      idempotencyKey: randomUUID(),
    },
  });
  expect(invalid.statusCode).toBe(400);
});

it("accepts a separate follow-up with masked reported notes and preserves the earlier result", async () => {
  const { app } = setup();
  const headers = await session(app);
  async function submit(input: typeof defaultIntake) {
    const response = await app.inject({
      method: "POST",
      url: "/api/analyses",
      headers,
      payload: { intake: input, idempotencyKey: randomUUID() },
    });
    expect(response.statusCode).toBe(200);
    return response.json();
  }
  const first = await submit(defaultIntake);
  const next = await submit({
    ...defaultIntake,
    inputVersion: 2,
    contact: "replied",
    details: {
      ...emptyDetails,
      inspection: "yes",
      technicianNote: "밸브 상태 확인 필요",
      reply: "점검 일정 문의 010-1234-5678",
    },
  });
  expect(next.analysisId).not.toBe(first.analysisId);
  expect(next.userReportedFacts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "사용자가 전한 기사 소견",
        provenance: "relayed_technician",
        value: "밸브 상태 확인 필요",
      }),
      expect.objectContaining({
        key: "사용자가 전한 상대방 답변",
        provenance: "landlord_claim",
        value: "점검 일정 문의 [연락처 가림]",
      }),
    ]),
  );
  const original = await app.inject({
    method: "GET",
    url: `/api/analyses/${first.analysisId}`,
    headers,
  });
  expect(original.statusCode).toBe(200);
  expect(original.json().result).toEqual(first);
  const danger = await submit({
    ...defaultIntake,
    inputVersion: 3,
    details: {
      ...emptyDetails,
      inspection: "yes",
      technicianNote: "가스 냄새가 납니다",
    },
  });
  expect(danger.status).toBe("safety_priority");
});
