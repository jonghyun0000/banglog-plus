import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import {
  basicUsGuide,
  usGuideInputSchema,
  usGuideResultSchema,
  type UsCitation,
  type UsGuideInput,
  type UsGuideResult,
} from "../../shared/us-guide.js";
import { clientIp } from "../admin/routes.js";
import { publicConfig, type Config } from "../config.js";
import { Operations } from "../operations.js";
import type { PostgresRepository } from "../repositories/postgres.js";
import { readUsSources, type UsEvidence } from "../sources/us-housing.js";

interface Action {
  id: string;
  text: string;
  source: UsCitation | null;
}
const planSchema = z
  .object({ actions: z.array(z.string()).min(3).max(6) })
  .strict();
type Planner = (
  input: UsGuideInput,
  actions: Action[],
  signal: AbortSignal,
) => Promise<string[]>;
const instructions =
  "Prioritize useful next steps for a tenant in the stated US jurisdiction and housing type. Pick only the supplied action IDs. Include both record and contact and at least one relevant source-based action. Preserve each action once. Do not decide liability, invent laws or financial remedies. Return the most useful action first.";
function plannerPayload(input: UsGuideInput, actions: Action[]) {
  return JSON.stringify({
    state: input.state,
    issue: input.issue,
    contact: input.contact,
    phaPublicHousing: input.hudHousing === true,
    language: input.language,
    actions: actions.map(({ id, text, source }) => ({
      id,
      text,
      ...(source
        ? {
            sourceId: source.id,
            jurisdiction: source.jurisdiction,
            summary: source.summary,
            scope: source.scope,
          }
        : {}),
    })),
  });
}
function createPlanner(config: Config): Planner {
  const client = new OpenAI({
    apiKey: config.OPENAI_API_KEY,
    maxRetries: 0,
    timeout: config.OPENAI_TIMEOUT_MS,
  });
  return async (input, actions, signal) => {
    const response = await client.responses.parse(
      {
        model: config.OPENAI_MODEL,
        instructions,
        input: plannerPayload(input, actions),
        max_output_tokens: Math.min(600, config.MAX_OUTPUT_TOKENS),
        store: false,
        text: { format: zodTextFormat(planSchema, "us_repair_actions") },
      },
      { signal },
    );
    if (response.status !== "completed" || !response.output_parsed)
      throw new Error("US_PLAN_INCOMPLETE");
    return planSchema.parse(response.output_parsed).actions;
  };
}
function legalAction(source: UsEvidence, en: boolean): Action {
  const byTrigger = {
    habitability: en
      ? "List the essential facilities or living conditions affected and compare them with the protections and exceptions in this state law."
      : "생활에 지장이 생긴 설비나 환경을 적고 주법의 보호 범위와 예외를 확인하세요.",
    repairNotice: en
      ? "Keep proof of when and how notice was given and of the landlord’s response. Review the conditions in this California law with local help before taking a financial step."
      : "언제 어떻게 알렸는지, 집주인이 어떻게 답했는지 보관하세요. 비용에 관한 결정을 내리기 전에 캘리포니아 조문의 요건을 지역 지원기관과 확인하세요.",
    publicHousing: en
      ? "Use the repair reporting process in your public housing agency lease. Keep the work-order number and any response."
      : "공공주택 운영기관과 맺은 임대차 계약에서 수선 접수 방법을 확인하고 접수번호와 답변을 보관하세요.",
    deposit: en
      ? "Compare each deduction and its evidence with the scope of the cited state deposit law."
      : "보증금 공제 항목과 증빙을 해당 주의 보증금 법령과 대조하세요.",
  };
  return {
    id: source.citation.id,
    text: byTrigger[source.trigger],
    source: source.citation,
  };
}
interface GuideDependencies {
  read(input: UsGuideInput): Promise<UsEvidence[]>;
  plan?: Planner;
  guardedCall?(
    tokens: number,
    work: () => Promise<string[]>,
  ): Promise<string[]>;
  model?: string;
  maxOutput?: number;
}
function compose(
  input: UsGuideInput,
  actions: Action[],
  model?: string,
): UsGuideResult {
  return usGuideResultSchema.parse({
    country: "US",
    state: input.state,
    language: input.language,
    mode: model ? "live" : "sources",
    steps: actions.map((action) => action.text),
    stepSourceIds: actions.map((action) => action.source?.id ?? null),
    citations: actions.flatMap((action) =>
      action.source ? [action.source] : [],
    ),
    ...(model ? { model } : {}),
  });
}
export async function makeUsGuide(
  input: UsGuideInput,
  deps: GuideDependencies,
  signal: AbortSignal,
): Promise<UsGuideResult> {
  const basic = basicUsGuide(input);
  if (input.danger || signal.aborted) return basic;
  const evidence = await deps.read(input).catch(() => null);
  if (!evidence) return { ...basic, sourceLookup: "unavailable" };
  if (!evidence.length) return basic;
  const neutral: Action[] = basic.steps.map((text, i) => ({
    id: i === 0 ? "record" : "contact",
    text,
    source: null,
  }));
  const localActions = [
    ...neutral,
    ...evidence.map((source) => legalAction(source, input.language === "en")),
  ];
  const local = compose(input, localActions);
  const permitted = evidence.filter((source) => source.externalAllowed);
  if (
    !input.aiConsent ||
    !permitted.length ||
    !deps.plan ||
    !deps.guardedCall ||
    !deps.model ||
    signal.aborted
  )
    return local;
  const allowed = [
    ...neutral,
    ...permitted.map((source) => legalAction(source, input.language === "en")),
  ];
  const tokens =
    Buffer.byteLength(instructions + plannerPayload(input, allowed), "utf8") +
    512 +
    (deps.maxOutput ?? 600);
  try {
    const ids = await deps.guardedCall(tokens, () =>
      deps.plan!(input, allowed, signal),
    );
    const byId = new Map(allowed.map((action) => [action.id, action]));
    if (
      ids.length < 3 ||
      ids.length > allowed.length ||
      new Set(ids).size !== ids.length ||
      !ids.includes("record") ||
      !ids.includes("contact") ||
      ids.some((id) => !byId.has(id)) ||
      signal.aborted
    )
      return local;
    return compose(
      input,
      ids.map((id) => byId.get(id)!),
      deps.model,
    );
  } catch {
    return local;
  }
}
export function registerUsRepairGuide(
  app: FastifyInstance,
  config: Config,
  repo: PostgresRepository | null,
) {
  const ops = repo ? new Operations(repo) : undefined;
  const planner =
    repo && config.AI_MODE === "live" && publicConfig(config).ready
      ? createPlanner(config)
      : undefined;
  app.post("/api/us/repair-guide", async (req, reply) => {
    const input = usGuideInputSchema.parse(req.body);
    const controller = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableEnded) controller.abort();
    };
    reply.raw.on("close", onClose);
    try {
      return await makeUsGuide(
        input,
        {
          read: (data) =>
            repo ? readUsSources(repo, data) : Promise.resolve([]),
          plan: planner,
          model: config.OPENAI_MODEL,
          maxOutput: Math.min(600, config.MAX_OUTPUT_TOKENS),
          guardedCall:
            repo && ops
              ? async (tokens, work) => {
                  const ip = createHash("sha256")
                    .update(clientIp(req))
                    .digest("hex");
                  await ops.rate(`us-guide:${ip}`, 12, 3600000);
                  const lease = await ops.lease(config.MAX_CONCURRENT);
                  try {
                    if (controller.signal.aborted)
                      throw new Error("US_GUIDE_CANCELLED");
                    const usd = config.DAILY_BUDGET_USD
                      ? (tokens *
                          Math.max(
                            Number(config.INPUT_USD_PER_MILLION),
                            Number(config.OUTPUT_USD_PER_MILLION),
                          )) /
                        1e6
                      : null;
                    await repo.reserve(tokens, usd, {
                      calls: config.MAX_DAILY_CALLS,
                      tokens: config.MAX_DAILY_TOKENS,
                      usd: config.DAILY_BUDGET_USD
                        ? Number(config.DAILY_BUDGET_USD)
                        : null,
                    });
                    return await work();
                  } finally {
                    await ops.release(lease);
                  }
                }
              : undefined,
        },
        controller.signal,
      );
    } finally {
      reply.raw.removeListener("close", onClose);
    }
  });
}
