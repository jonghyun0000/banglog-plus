import { randomUUID } from "node:crypto";
import { isDeepStrictEqual, parseArgs } from "node:util";
import statutes from "../data/official-statutes.v3.json" with { type: "json" };
import cases from "../data/official-judgments.v1.json" with { type: "json" };
import {
  analysisSchema,
  consentVersion,
  defaultIntake,
  intakeSchema,
  type Analysis,
  type Intake,
} from "../shared/schema.js";
import { maskPersonalData } from "../shared/safety.js";

const scenarios: {
  name: string;
  input: Partial<Intake>;
  // At least one source in each group must appear in an actual step.
  requiredGroups: string[][];
}[] = [
  {
    name: "mold-notice",
    input: {
      issue: "mold",
      observation: "furniture",
      discovered: "long",
      contact: "replied",
      description:
        "작은방 벽에 곰팡이를 발견했는데 뒤늦게 집주인에게 알렸어요. 그 사이 옷장까지 번져 손해가 생겼어요. 집주인은 처음 연락받았다고 답했어요. 발견일 사진과 문자 기록이 있고 집주인이 수선할 수 있었던 때와 물건 피해를 확인하고 싶어요.",
    },
    requiredGroups: [["2014na13609"], ["civil-634"]],
  },
  {
    name: "boiler-replacement",
    input: {
      issue: "boiler",
      observation: "hotwater",
      cause: "aging",
      causeSource: "technician",
      contact: "cost",
      installed: "original",
      description:
        "온수가 끊겨 집주인에게 수리를 요청했어요. 기사는 노후된 보일러와 배관의 전면 교체가 필요하다고 말했어요. 집주인은 수선비 특약을 들어 교체 비용을 요구했어요. 임대인의 수선 범위와 특약을 어떻게 확인할까요?",
      contract:
        "세입자가 일상적인 수리비를 부담한다고 적혀 있고 전면 교체에 대한 문구는 찾지 못했어요.",
    },
    requiredGroups: [["94da34692"], ["civil-623"]],
  },
  {
    name: "common-pipe",
    input: {
      issue: "leak",
      observation: "pipe",
      contact: "cost",
      description:
        "호실별로 등기된 구분소유 건물에 살고 있어요. 관리사무소에서는 공용 수직배관의 이음새 부근에서 물이 샌다고 해요. 집주인과 관리단에 공용부분 보수 절차와 구분소유자 사이의 비용 분담 기준을 묻고 싶어요.",
    },
    requiredGroups: [["building-16", "building-17"]],
  },
  {
    name: "repair-mediation",
    input: {
      issue: "leak",
      observation: "ceiling",
      contact: "replied",
      description:
        "천장 누수를 집주인에게 알렸지만 수리를 거절했고 유지·수선 의무에 대한 합의가 안 됐어요. 주택임대차 분쟁조정을 신청할 수 있는지, 어떤 기록을 준비해서 어디에 문의하면 좋을지 알고 싶어요.",
    },
    requiredGroups: [["housing-14"]],
  },
  {
    name: "restoration-original-damage",
    input: {
      issue: "surface",
      observation: "floor-dent",
      discovered: "long",
      preexisting: "yes",
      contact: "cost",
      description:
        "입주 때부터 있었던 장판 찍힘을 입주 당일 사진과 점검표에 남겼어요. 퇴실 때 집주인이 전체 장판 원상회복 비용을 보증금에서 공제하겠다고 했어요. 기존 하자까지 돌려놓아야 하는지와 비교할 기록이 궁금해요.",
    },
    requiredGroups: [["2023da249661"], ["civil-615", "civil-654"]],
  },
  {
    name: "fixture-return-damage",
    input: {
      issue: "fixture",
      observation: "fridge",
      installed: "original",
      preexisting: "unknown",
      contact: "cost",
      otherClaim: "damage",
      description:
        "퇴거하면서 집에 있던 옵션 냉장고를 반환했어요. 집주인이 냉장고 문이 파손됐다며 제 과실을 이유로 손해배상을 청구했어요. 언제 손상됐는지는 다투고 있어 입주 당시 사진과 반환 상태, 기사 점검으로 무엇을 확인할지 알고 싶어요.",
    },
    requiredGroups: [["2018da291347"]],
  },
  {
    name: "condensation-structure",
    input: {
      issue: "mold",
      observation: "condensation",
      contact: "replied",
      discovered: "week",
      description:
        "창틀과 바닥에 물방울이 맺히는 결로가 생겼어요. 집주인은 환기 문제를 말하고 저는 단열과 방습 상태가 궁금해요. 단열층 상태나 환기 습도에 관한 기사 점검은 아직 없어요. 어느 부분을 나눠 확인해야 할까요?",
    },
    requiredGroups: [["2010da89876"]],
  },
];
const canonicalSources = [...statutes.sources, ...cases.sources];
const canonicalChunks = [...statutes.chunks, ...cases.chunks];

function snippet(value = ""): string {
  return maskPersonalData(value)
    .replace(/Bearer\s+[^\s]+|(?:[a-z\d_.-]{32,})/giu, "[가림]")
    .replace(/[\p{C}]+/gu, " ")
    .slice(0, 168);
}

function assess(value: Analysis, groups: string[][], intake: Intake) {
  const problems = new Set<string>();
  const check = (passed: unknown, message: string) => {
    if (!passed) problems.add(message);
  };
  const knownId = (id: string) =>
    canonicalSources.some((s) => s.id === id) ? id : "unknown-source";
  const retrieved = value.retrieval?.chunks ?? [];
  const steps = value.tailoredResponse?.steps ?? [];
  const facts = new Set(value.userReportedFacts.map((f) => f.key));
  check(
    value.mode === "live" && !value.fallback && /^gpt-/i.test(value.model),
    "expected a live GPT result",
  );
  check(
    !!value.aiExplanation && /[가-힣]/u.test(value.aiExplanation),
    "missing Korean GPT explanation",
  );
  check(steps.length >= 2, "missing tailored action steps");
  check(
    value.retrieval?.method === "postgres-fact-scope-2",
    "wrong retrieval method",
  );
  for (const passage of retrieved) {
    check(
      canonicalChunks.some(
        (chunk) =>
          chunk.id === passage.id &&
          chunk.sourceId === passage.sourceId &&
          chunk.sourceVersion === passage.sourceVersion,
      ),
      "unexpected retrieved chunk or version",
    );
  }
  for (const citation of value.citedClaims) {
    const source = canonicalSources.find(
      (s) => s.id === citation.sourceId && s.version === citation.sourceVersion,
    );
    check(
      source &&
        source.issues.includes(intake.issue) &&
        source.location === citation.location &&
        value.sources.some((s) => isDeepStrictEqual(s, source)),
      "source metadata does not match this release or issue",
    );
    check(
      retrieved.some(
        (r) =>
          r.sourceId === citation.sourceId &&
          r.sourceVersion === citation.sourceVersion &&
          canonicalChunks.some(
            (c) => c.id === r.id && c.claim === citation.claim,
          ),
      ),
      "cited claim does not match a retrieved approved passage",
    );
  }
  const applied = new Set<string>();
  for (const step of steps) {
    check(
      step.factKeys.length && step.factKeys.every((key) => facts.has(key)),
      "step refers to an unknown fact",
    );
    check(
      step.citations.length &&
        /[가-힣]/u.test(step.action) &&
        /[가-힣]/u.test(step.reason),
      "missing Korean action, reason, or citation",
    );
    for (const citation of step.citations) {
      check(
        value.citedClaims.some((c) => isDeepStrictEqual(c, citation)),
        "step has an unpaired claim, location, or source version",
      );
      applied.add(citation.sourceId);
    }
  }
  for (const group of groups) {
    check(
      group.some((id) => applied.has(id)),
      "missing step citation: " + group.join(" or "),
    );
  }
  const approvedVersion = (id: string, version: string) =>
    canonicalSources.some((s) => s.id === id && s.version === version)
      ? version
      : "unrecognized-version";
  return {
    passed: problems.size === 0,
    problems: [...problems],
    mode: value.mode,
    fallback:
      value.fallback && /^[A-Z_]{1,45}$/.test(value.fallback.reason)
        ? value.fallback.reason
        : Boolean(value.fallback),
    model: /^[a-z\d.-]{1,32}$/i.test(value.model)
      ? value.model
      : "unrecognized-model",
    explanation: snippet(value.aiExplanation),
    retrieved: retrieved.map((c) => [
      knownId(c.sourceId),
      approvedVersion(c.sourceId, c.sourceVersion),
    ]),
    cited: value.citedClaims.map((c) => [
      knownId(c.sourceId),
      approvedVersion(c.sourceId, c.sourceVersion),
    ]),
    steps: steps.map((s) => ({
      title: snippet(s.title),
      action: snippet(s.action),
      reason: snippet(s.reason),
      citations: s.citations.map((c) => [
        knownId(c.sourceId),
        approvedVersion(c.sourceId, c.sourceVersion),
      ]),
    })),
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      "run-live": { type: "boolean", default: false },
      only: { type: "string" },
      "all-cases": { type: "boolean", default: false },
      base: { type: "string", default: "https://banglog-plus.vercel.app" },
    },
  });
  const selected = scenarios.filter((s, index) =>
    values.only ? s.name === values.only : values["all-cases"] || index < 4,
  );
  if (!selected.length) throw Error("Unknown scenario");
  for (const s of selected)
    intakeSchema.parse({
      ...defaultIntake,
      safety: "none",
      discovered: "week",
      ...s.input,
    });
  if (!values["run-live"]) {
    console.log(
      "No requests sent. Use --run-live to run: " +
        selected.map((s) => s.name).join(", "),
    );
    return;
  }
  const base = new URL(values.base);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  )
    throw Error("Expected an HTTPS origin");
  const request = (
    path: string,
    method: string,
    body?: unknown,
    token?: string,
  ) =>
    fetch(new URL(path, base), {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(75_000),
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const session = await request("/api/sessions", "POST", {
    noticeAccepted: true,
    consentVersion,
  });
  if (!session.ok) throw Error("Session creation HTTP " + session.status);
  const { token } = await session.json();
  if (typeof token !== "string" || !token) throw Error("Session token missing");
  let failures = 0;
  try {
    for (const [index, scenario] of selected.entries()) {
      const intake = intakeSchema.parse({
        ...defaultIntake,
        safety: "none",
        discovered: "week",
        ...scenario.input,
        inputVersion: index + 1,
      });
      try {
        const response = await request(
          "/api/analyses",
          "POST",
          {
            intake,
            responseLanguage: "ko",
            idempotencyKey: randomUUID(),
          },
          token,
        );
        if (!response.ok) {
          console.log(
            JSON.stringify({
              scenario: scenario.name,
              passed: false,
              http: response.status,
            }),
          );
          failures++;
          continue;
        }
        const parsed = analysisSchema.safeParse(await response.json());
        if (!parsed.success) {
          console.log(
            JSON.stringify({
              scenario: scenario.name,
              passed: false,
              problem: "invalid response shape",
            }),
          );
          failures++;
          continue;
        }
        const result = assess(parsed.data, scenario.requiredGroups, intake);
        console.log(JSON.stringify({ scenario: scenario.name, ...result }));
        if (!result.passed) failures++;
      } catch {
        console.log(
          JSON.stringify({
            scenario: scenario.name,
            passed: false,
            problem: "request or response failed",
          }),
        );
        failures++;
      }
    }
  } finally {
    const deletion = await request("/api/session", "DELETE", undefined, token);
    console.log(
      JSON.stringify({
        sessionDeleted: deletion.status === 204,
        http: deletion.status,
      }),
    );
    if (deletion.status !== 204) failures++;
  }
  if (failures) process.exitCode = 1;
}

await main();
