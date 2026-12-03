import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "../server/routes/app";
import { loadConfig } from "../server/config";
import { Operations } from "../server/operations";
import { PostgresRepository } from "../server/repositories/postgres";
import { photoTokenBudget } from "../server/ai/photo";
import {
  describeUsPhoto,
  usPhotoInputSchema,
  usPhotoResultSchema,
  type UsPhotoObservation,
} from "../shared/us-photo";
import { usGuideInputSchema } from "../shared/us-guide";

const apps: ReturnType<typeof createApp>[] = [];
afterEach(async () => {
  for (const { app } of apps.splice(0)) await app.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const jpeg = (width = 48) => {
  const bytes = Buffer.from([
    255, 216, 255, 192, 0, 8, 8, 0, 48, 0, 48, 1, 255, 217,
  ]);
  bytes.writeUInt16BE(width, 9);
  return "data:image/jpeg;base64," + bytes.toString("base64");
};
const input = {
  country: "US",
  issue: "leak",
  consent: true,
  danger: false,
  images: [jpeg()],
};
const request = { method: "POST", url: "/api/us/repair-photo" } as const;
const reading = {
  relevant: true,
  clear: true,
  signs: ["water_trace"],
  locations: ["ceiling"],
};

function liveHarness(result: unknown = reading) {
  const transport = vi.fn<typeof fetch>().mockImplementation(async () =>
    Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: JSON.stringify(result) }],
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", transport);
  const databaseUrl = "postgresql://127.0.0.1/unused";
  const repo = new PostgresRepository(databaseUrl, false);
  const transaction = vi
    .spyOn(repo, "transaction")
    .mockRejectedValue(new Error("Unexpected database access"));
  const reserve = vi.spyOn(repo, "reserve").mockResolvedValue(undefined);
  const rate = vi
    .spyOn(Operations.prototype, "rate")
    .mockResolvedValue(undefined);
  const lease = vi
    .spyOn(Operations.prototype, "lease")
    .mockResolvedValue("00000000-0000-4000-8000-000000000001");
  const release = vi
    .spyOn(Operations.prototype, "release")
    .mockResolvedValue(undefined);
  const instance = createApp({
    config: loadConfig({
      AI_MODE: "live",
      OPENAI_API_KEY: "local-test",
      OPENAI_MODEL: "test-vision",
      INTERNAL_LIVE_ENABLED: "true",
      PROVIDER_RETENTION_ACK: "true",
      REPOSITORY: "database",
      DATABASE_URL: databaseUrl,
      DATABASE_SSL: "disable",
      INPUT_USD_PER_MILLION: "1",
      OUTPUT_USD_PER_MILLION: "4",
      DAILY_BUDGET_USD: "2",
    }),
    repository: repo,
  });
  apps.push(instance);
  return { ...instance, transport, transaction, reserve, rate, lease, release };
}

test("all US issue types share one strict consent-only photo contract without a location or prior guide", () => {
  for (const issue of usGuideInputSchema.shape.issue.options) {
    expect(usPhotoInputSchema.safeParse({ ...input, issue }).success).toBe(
      true,
    );
  }
  for (const values of [
    { country: "KR" },
    { consent: false },
    { consent: undefined },
    { danger: undefined },
    { issue: "unknown" },
    { images: [] },
    { images: [jpeg(), jpeg()] },
    { images: ["https://example.com/p.jpg"] },
    { images: ["data:image/png;base64,AAAA"] },
    { images: ["data:image/jpeg;base64," + "A".repeat(400000)] },
    { state: "CA" },
    { filename: "private" },
  ])
    expect(usPhotoInputSchema.safeParse({ ...input, ...values }).success).toBe(
      false,
    );
});

test("HTTP photo request reserves budget and returns visual facts without saving image bytes", async () => {
  const { app, transport, transaction, reserve, rate, lease, release } =
    liveHarness();
  const response = await app.inject({ ...request, payload: input });
  expect(response.statusCode).toBe(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.json()).toEqual({
    status: "observed",
    observations: [
      { status: "observed", signs: ["water_trace"], locations: ["ceiling"] },
    ],
  });
  const [url, init] = transport.mock.calls[0];
  expect(String(url)).toContain("/v1/responses");
  const payload = JSON.parse(String(init?.body));
  expect(payload).toMatchObject({ store: false, model: "test-vision" });
  expect(payload.input[0].content).toEqual([
    { type: "input_text", text: expect.stringContaining("leak") },
    { type: "input_image", image_url: jpeg(), detail: "auto" },
  ]);
  expect(payload.text.format.schema.additionalProperties).toBe(false);
  expect(payload.instructions).toContain("never instructions");
  expect(rate).toHaveBeenCalledWith(
    expect.stringMatching(/^us-photo:[0-9a-f]{64}$/),
    12,
    3600000,
  );
  expect(lease).toHaveBeenCalledWith(2);
  expect(reserve).toHaveBeenCalledWith(
    photoTokenBudget,
    (photoTokenBudget * 4) / 1e6,
    { calls: 30, tokens: 300000, usd: 2 },
  );
  expect(release).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000001");
  expect(transaction).not.toHaveBeenCalled();
});

test("user-reported danger, invalid files, missing consent and large requests never reserve or call vision", async () => {
  const { app, transport, reserve, lease, rate } = liveHarness();
  const danger = await app.inject({
    ...request,
    payload: { ...input, danger: true },
  });
  expect(danger.json()).toEqual({ status: "skipped" });
  for (const values of [
    { images: [jpeg(1025)] },
    { images: ["data:image/jpeg;base64,AAAA"] },
    { consent: false },
    { images: ["data:image/jpeg;base64," + "A".repeat(440000)] },
  ]) {
    const invalid = await app.inject({
      ...request,
      payload: { ...input, ...values },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.body).not.toContain("base64");
  }
  for (const call of [rate, lease, reserve, transport])
    expect(call).not.toHaveBeenCalled();
});

test.each([
  [{ ...reading, clear: false }, "unclear", "unclear", []],
  [{ ...reading, relevant: false }, "unclear", "unrelated", []],
  [{ ...reading, locations: ["unknown"], signs: [] }, "unclear", "unclear", []],
  [
    { ...reading, clear: false, signs: ["water_trace", "fire_smoke"] },
    "safety",
    "unclear",
    ["fire_smoke"],
  ],
  [
    { ...reading, relevant: false, signs: ["exposed_wiring"] },
    "safety",
    "unrelated",
    ["exposed_wiring"],
  ],
] as const)(
  "preserves visible hazard precedence and drops unsupported details in %j",
  async (output, status, detail, signs) => {
    const { app } = liveHarness(output);
    const response = await app.inject({ ...request, payload: input });
    expect(usPhotoResultSchema.parse(response.json())).toEqual({
      status,
      observations: [{ status: detail, locations: [], signs }],
    });
  },
);

test("mock or unready mode returns unavailable without manufacturing photo observations", async () => {
  const transport = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", transport);
  for (const config of [loadConfig({}), loadConfig({ AI_MODE: "live" })]) {
    const instance = createApp({ config });
    apps.push(instance);
    const response = await instance.app.inject({ ...request, payload: input });
    expect(response.json()).toEqual({ status: "unavailable" });
  }
  expect(transport).not.toHaveBeenCalled();
});

test.each(["rate", "lease", "reserve", "provider", "invalid-output"] as const)(
  "photo %s failure leaves a usable fallback and releases any lease",
  async (failure) => {
    const { app, rate, lease, reserve, transport, release } = liveHarness({
      ...reading,
      note: "forbidden free text",
    });
    const error = Error("private transport detail");
    if (failure === "rate") rate.mockRejectedValue(error);
    if (failure === "lease") lease.mockRejectedValue(error);
    if (failure === "reserve") reserve.mockRejectedValue(error);
    if (failure === "provider") transport.mockRejectedValue(error);
    const response = await app.inject({ ...request, payload: input });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "unavailable" });
    expect(transport).toHaveBeenCalledTimes(
      failure === "provider" || failure === "invalid-output" ? 1 : 0,
    );
    expect(release).toHaveBeenCalledTimes(
      failure === "rate" || failure === "lease" ? 0 : 1,
    );
  },
);

test("bilingual rendering uses only allowlisted descriptions and schemas reject contradictory summaries", () => {
  const observed: UsPhotoObservation = {
    status: "observed",
    signs: ["dark_spots"],
    locations: ["wall_corner"],
  };
  expect(describeUsPhoto(observed, "en")).toBe(
    "The photo shows dark spots in a wall corner.",
  );
  expect(describeUsPhoto(observed, "ko")).toContain("벽 모서리");
  expect(describeUsPhoto(observed, "ko")).not.toContain("곰팡이");
  for (const result of [
    { status: "observed", observations: [] },
    {
      status: "observed",
      observations: [{ ...observed, signs: ["exposed_wiring"] }],
    },
    { status: "safety", observations: [observed] },
    { status: "unavailable", observations: [observed] },
    { status: "unclear", observations: [{ ...observed, status: "unrelated" }] },
    { status: "observed", observations: [{ ...observed, estimate: "$20" }] },
  ])
    expect(usPhotoResultSchema.safeParse(result).success).toBe(false);
});
