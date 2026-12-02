import { expect, it } from "vitest";
import { defaultIntake, type Intake } from "../shared/schema.js";
import {
  applicableSources,
  conditionalSourceIds,
} from "../server/sources/relevance.js";

const eligible = (patch: Partial<Intake>) =>
  applicableSources({ ...defaultIntake, ...patch });

it("keeps ordinary drain faults on maintenance and notice even when the fault persists", () => {
  const ids = eligible({
    issue: "drain",
    observation: "slow-drain",
    contact: "waiting",
    description: "욕실 물이 천천히 내려가요. 관리사무소에도 연락했어요.",
    drain: {
      scope: "multiple",
      location: "floor",
      chemical: "no",
      overflow: "no",
      attempted: "cleaned",
    },
  });
  expect(ids).toEqual(["civil-623", "civil-634", "easylaw-repair"]);
});

it.each<[Partial<Intake>, string]>([
  [
    {
      description:
        "수리업체가 공사를 위해 집에 들어오겠다고 해서 출입 일정을 정하려고 해요.",
    },
    "civil-624",
  ],
  [
    { description: "수리비를 먼저 지불했고 영수증을 보관 중이에요." },
    "civil-626",
  ],
  [{ description: "누수로 방 하나를 쓸 수 없어요." }, "civil-627"],
  [
    { description: "The water damage means I cannot use the bedroom." },
    "civil-627",
  ],
  [{ description: "수리비 분쟁조정을 신청하고 싶어요." }, "housing-14"],
  [
    {
      issue: "leak",
      description:
        "구분소유 건물이고 기사님이 공용 배관을 살펴봐야 한다고 했어요.",
    },
    "building-16",
  ],
  [
    {
      issue: "drain",
      description:
        "Who covers the condominium's shared drain pipe repair costs?",
    },
    "building-17",
  ],
  [
    {
      issue: "surface",
      description:
        "입주 당시 있었던 장판 손상에 대해 퇴거 원상회복을 요구받았어요.",
    },
    "2023da249661",
  ],
  [
    {
      issue: "fixture",
      installed: "original",
      otherClaim: "damage",
      observation: "washer",
    },
    "2018da291347",
  ],
  [
    {
      issue: "boiler",
      description:
        "기사가 노후 배관 전체 교체가 필요하다고 했어요. 계약 특약은 작은 수리만 언급해요.",
    },
    "94da34692",
  ],
  [
    {
      issue: "mold",
      observation: "condensation",
      description: "집주인은 환기 부족이라고 하고 기사는 단열 점검을 권했어요.",
    },
    "2010da89876",
  ],
  [
    {
      issue: "mold",
      discovered: "long",
      contact: "no",
      description: "곰팡이가 옷장까지 번졌어요.",
    },
    "2014na13609",
  ],
])(
  "uses concrete repair facts to consider the matching source %#",
  (input, sourceId) => {
    expect(eligible(input)).toContain(sourceId);
  },
);

it.each<[Partial<Intake>, string]>([
  [{ issue: "surface", observation: "floor-dent" }, "2023da249661"],
  [
    {
      issue: "surface",
      description: "이제 퇴실해요. 원상회복 견적을 받았어요.",
    },
    "2023da249661",
  ],
  [
    { issue: "drain", description: "옆집도 배수가 느리고 물이 역류해요." },
    "building-16",
  ],
  [
    {
      issue: "drain",
      description: "우리 집 배수구가 막혀 관리사무소에 문의했어요.",
    },
    "building-17",
  ],
  [
    {
      issue: "drain",
      contact: "cost",
      description: "수리비를 부담하라고 합니다.",
    },
    "civil-626",
  ],
  [
    {
      issue: "drain",
      observation: "blocked-drain",
      description: "세면대를 쓸 수 없어요.",
    },
    "civil-627",
  ],
  [{ issue: "boiler", description: "보일러가 켜지지 않아요." }, "94da34692"],
  [{ issue: "mold", observation: "condensation" }, "2010da89876"],
  [
    { issue: "fixture", installed: "own", otherClaim: "damage" },
    "2018da291347",
  ],
  [
    {
      issue: "mold",
      discovered: "long",
      contact: "no",
      description: "작은 얼룩이 있어요.",
    },
    "2014na13609",
  ],
])(
  "requires the material fact for the specialized source %#",
  (input, sourceId) => {
    expect(eligible(input)).not.toContain(sourceId);
  },
);

it.each([
  "공동주택에서 공동 배관이 고장났어요.",
  "단일 소유 다가구 주택의 공용 배관 비용 문의입니다.",
  "집합건물이 아닌 다가구의 공용 배관입니다.",
  "집합건물인지 모르지만 배관은 공용 배관이라고 들었어요.",
  "The shared pipe is in a single-owner building.",
  "집합건물인데 세면대에 이물질이 있어요.",
])(
  "requires both sectional ownership and common-area facts for the building statutes",
  (description) => {
    const ids = eligible({ issue: "drain", contact: "cost", description });
    expect(ids).not.toContain("building-16");
    expect(ids).not.toContain("building-17");
  },
);

it("keeps restoration authorities and the fact-specific analogy available together", () => {
  const ids = eligible({
    issue: "surface",
    preexisting: "yes",
    description: "입주 전 장판 손상을 퇴실 원상회복에 포함하겠다고 해요.",
  });
  expect(ids.slice(0, 4)).toEqual([
    "2023da249661",
    "civil-615",
    "civil-654",
    "civil-623",
  ]);
  expect(new Set(conditionalSourceIds).size).toBe(conditionalSourceIds.length);
});
