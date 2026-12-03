import { z } from "zod";
import {
  caScenarios,
  knownCaScenarios,
  knownCaFirstAction,
} from "./ca-repair.js";
import { getUsState } from "./us-states.js";

const stateCode = z
  .string()
  .refine(
    (value) =>
      value === "unknown" || value === "other" || Boolean(getUsState(value)),
    { message: "Choose a U.S. state, DC, another jurisdiction, or unknown." },
  );
export const usGuideInputSchema = z
  .object({
    country: z.literal("US"),
    state: stateCode,
    language: z.enum(["en", "ko"]),
    issue: z.enum([
      "leak",
      "mold",
      "heat",
      "plumbing",
      "electrical",
      "other",
      "deposit",
    ]),
    contact: z.enum(["not-yet", "reported", "refused"]),
    danger: z.boolean(),
    hudHousing: z.boolean().optional(),
    aiConsent: z.boolean(),
    scenario: z.enum(caScenarios).optional(),
  })
  .strict();
export type UsGuideInput = z.infer<typeof usGuideInputSchema>;
export const usCitationSchema = z
  .object({
    id: z.string(),
    version: z.string(),
    title: z.string(),
    url: z.string().url().startsWith("https://"),
    summary: z.string(),
    scope: z.string(),
    jurisdiction: z.enum(["US-FED", "US-CA", "US-NY"]),
  })
  .strict();
export type UsCitation = z.infer<typeof usCitationSchema>;
export const usGuideResultSchema = z
  .object({
    country: z.literal("US"),
    state: stateCode,
    language: z.enum(["en", "ko"]),
    mode: z.enum(["safety", "general", "sources", "live"]),
    sourceLookup: z.literal("unavailable").optional(),
    steps: z.array(z.string().min(1)).min(1).max(8),
    stepSourceIds: z.array(z.string().nullable()).min(1).max(8),
    citations: z.array(usCitationSchema).max(6),
    model: z.string().optional(),
    firstActionScenario: z.enum(knownCaScenarios).optional(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const ids = new Set(r.citations.map((citation) => citation.id));
    const hasSources = r.citations.length > 0;
    if (
      r.steps.length !== r.stepSourceIds.length ||
      ids.size !== r.citations.length ||
      r.stepSourceIds.some((id) => id !== null && !ids.has(id)) ||
      r.citations.some(
        (c) =>
          c.jurisdiction !== "US-FED" && c.jurisdiction !== `US-${r.state}`,
      ) ||
      ["sources", "live"].includes(r.mode) !== hasSources ||
      (r.sourceLookup === "unavailable" && r.mode !== "general") ||
      (r.mode === "live") !== Boolean(r.model) ||
      (r.firstActionScenario !== undefined &&
        (r.mode !== "live" ||
          r.state !== "CA" ||
          r.stepSourceIds[0] !== null ||
          r.steps[0] !== knownCaFirstAction(r.firstActionScenario, r.language)))
    )
      ctx.addIssue({
        code: "custom",
        message: "Invalid jurisdiction or citation mapping",
      });
  });
export type UsGuideResult = z.infer<typeof usGuideResultSchema>;

const observations: Record<UsGuideInput["issue"], [string, string]> = {
  leak: [
    "From a safe spot, record where water appears, when it began, and which rooms or fixtures are affected.",
    "안전한 곳에서 물이 보이는 위치와 처음 발견한 시각, 영향을 받은 방이나 설비를 기록하세요.",
  ],
  mold: [
    "Photograph the affected surface and note moisture, odors, and changes over time.",
    "문제 부위의 사진을 찍고 습기·냄새·범위의 변화를 기록하세요.",
  ],
  heat: [
    "Record which rooms have lost heat or hot water, the thermostat reading, and when the problem began.",
    "난방이나 온수가 끊긴 공간, 온도조절기 표시, 처음 발견한 시각을 기록하세요.",
  ],
  plumbing: [
    "Note which drains or fixtures are affected, whether water backs up, and what you have already tried.",
    "문제가 생긴 배수구나 설비, 물이 역류하는지, 이미 해본 조치를 기록하세요.",
  ],
  electrical: [
    "Record which lights or outlets stopped working and when. Leave wiring and panels closed for a qualified professional.",
    "어떤 조명·콘센트가 언제부터 작동하지 않는지 기록하고 배선과 분전반 점검은 전문가에게 맡기세요.",
  ],
  deposit: [
    "Gather your lease, move-in and move-out photos, the deposit statement, and any itemized estimates or receipts.",
    "계약서, 입주·퇴실 사진, 보증금 정산서, 항목별 견적서나 영수증을 모아 두세요.",
  ],
  other: [
    "Record the location, when you first noticed the problem, and its effect on using your home.",
    "문제가 생긴 위치, 처음 발견한 시각, 집을 사용하는 데 생긴 불편을 기록하세요.",
  ],
};
export function basicUsGuide(input: UsGuideInput): UsGuideResult {
  const ko = input.language === "ko";
  const enKo = (en: string, kr: string) => (ko ? kr : en);
  let steps: string[];
  if (input.danger) {
    steps = [
      enKo(
        "Move to a safe location if you can. Call 911 from a safe place if anyone is in immediate danger.",
        "이동할 수 있다면 안전한 곳으로 대피하세요. 지금 사람에게 위험이 있으면 안전한 곳에서 911에 연락하세요.",
      ),
    ];
  } else {
    const deposit = input.issue === "deposit";
    const contact = {
      "not-yet": deposit
        ? enKo(
            "Ask the landlord in writing for the reason and amount of each deduction. Keep a copy.",
            "집주인에게 공제 항목별 이유와 금액을 서면으로 요청하고 사본을 보관하세요.",
          )
        : enKo(
            "Send the landlord or property manager a dated repair request describing what you observed. Keep a copy.",
            "집주인이나 관리 담당자에게 날짜와 증상을 적어 점검을 요청하고 사본을 보관하세요.",
          ),
      reported: deposit
        ? enKo(
            "Keep the dated request and any reply together. Follow up in writing about unexplained deductions.",
            "보낸 날짜와 답변을 함께 보관하고 설명이 없는 공제 항목을 서면으로 다시 문의하세요.",
          )
        : enKo(
            "Keep the first request and any reply. Ask in writing when an inspection or repair can be arranged.",
            "처음 보낸 요청과 답변을 보관하고 점검·수리 가능한 일정을 서면으로 문의하세요.",
          ),
      refused: enKo(
        "Save the refusal and its date. Take the record to a local tenant assistance or legal aid office before deciding your next step.",
        "거절 답변과 날짜를 보관하고 다음 대응을 결정하기 전에 거주 지역의 임차인 지원기관이나 법률구조기관에 문의하세요.",
      ),
    }[input.contact];
    steps = [observations[input.issue][ko ? 1 : 0], contact];
  }
  return {
    country: "US",
    state: input.state,
    language: input.language,
    mode: input.danger ? "safety" : "general",
    steps,
    stepSourceIds: steps.map(() => null),
    citations: [],
  };
}
