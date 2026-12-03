export const knownCaScenarios = [
  "single-sink",
  "multi-backup",
  "replaceable-bulb",
  "fixture-check",
] as const;
export type KnownCaRepairScenario = (typeof knownCaScenarios)[number];
export const caScenarios = [...knownCaScenarios, "unsure"] as const;
export type CaRepairScenario = (typeof caScenarios)[number];

const issueScenarios = {
  plumbing: ["single-sink", "multi-backup"],
  electrical: ["replaceable-bulb", "fixture-check"],
} as const;

export function knownScenariosForIssue(
  issue: string,
): readonly KnownCaRepairScenario[] {
  return issue === "plumbing" || issue === "electrical"
    ? issueScenarios[issue]
    : [];
}

export function isCaRepairIssue(state: string, issue: string) {
  return state === "CA" && knownScenariosForIssue(issue).length > 0;
}

export function isScenarioForIssue(issue: string, scenario: CaRepairScenario) {
  const choices = knownScenariosForIssue(issue);
  return scenario === "unsure"
    ? choices.length > 0
    : choices.includes(scenario);
}

const firstActions = {
  "single-sink": {
    en: "If water is collecting, stop running the tap. Note which sink is affected and ask maintenance to check that drain.",
    ko: "물이 고이면 수도를 잠그세요. 어느 세면대나 싱크대인지 기록하고 해당 배수구를 점검해 달라고 요청하세요.",
  },
  "multi-backup": {
    en: "Stop using the affected fixtures, avoid contact with backed-up water, and call building maintenance to report the backup.",
    ko: "물이 역류하는 설비 사용을 멈추고 역류한 물에 닿지 않도록 하세요. 건물 관리 담당자에게 여러 곳에서 역류한다고 바로 알리세요.",
  },
  "replaceable-bulb": {
    en: "Switch the light off. If the cooled bulb is safely within reach, check its base and wattage before choosing a replacement.",
    ko: "조명을 끄세요. 전구가 식었고 안전하게 손이 닿는다면 기존 전구의 소켓과 소비전력을 확인한 뒤 같은 규격의 교체품을 고르세요.",
  },
  "fixture-check": {
    en: "Leave the fixture and wiring closed. Ask maintenance to arrange an electrical inspection and confirm any diagnostic fee.",
    ko: "등기구나 배선을 열지 마세요. 관리 담당자에게 전기 점검을 요청하고 점검비가 있는지 확인하세요.",
  },
  unsureDrain: {
    en: "Tell maintenance which sink or drain is affected, and ask what they need to check before quoting a price.",
    ko: "어느 세면대나 배수구에서 문제가 보이는지 알리고, 견적을 내기 전에 무엇을 점검해야 하는지 물어보세요.",
  },
  unsureLight: {
    en: "Leave the fixture closed and ask maintenance to identify whether the bulb or the fixture needs attention.",
    ko: "등기구를 열지 말고 전구와 등기구 중 어느 쪽을 확인해야 할지 관리 담당자에게 점검을 요청하세요.",
  },
};

export function sanJoseFirstAction(
  scenario: CaRepairScenario,
  issue: string,
  language: "en" | "ko",
) {
  if (scenario === "unsure")
    return firstActions[issue === "plumbing" ? "unsureDrain" : "unsureLight"][
      language
    ];
  return knownCaFirstAction(scenario, language);
}

export function knownCaFirstAction(
  scenario: KnownCaRepairScenario,
  language: "en" | "ko",
) {
  return firstActions[scenario][language];
}
