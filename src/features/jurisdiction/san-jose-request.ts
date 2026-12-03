import type { CaRepairScenario } from "../../../shared/ca-repair";
import type { UsGuideInput } from "../../../shared/us-guide";

const situations = {
  "single-sink": {
    en: "If water is collecting, stop running the tap. Note which sink is affected and ask maintenance to check that drain.",
    ko: "물이 고이면 수도를 잠그세요. 어느 세면대나 싱크대인지 기록하고 해당 배수구를 점검해 달라고 요청하세요.",
    fact: "Water isn’t draining properly from one sink in my unit.",
    request:
      "Could you arrange a drain inspection and let me know whether there is a fee for the visit?",
  },
  "multi-backup": {
    en: "Stop using the affected fixtures, avoid contact with backed-up water, and call building maintenance to report the backup.",
    ko: "물이 역류하는 설비 사용을 멈추고 역류한 물에 닿지 않도록 하세요. 건물 관리 담당자에게 여러 곳에서 역류한다고 바로 알리세요.",
    fact: "Water is backing up at more than one fixture in my unit.",
    request:
      "Could you arrange a prompt inspection and tell me when maintenance can come?",
  },
  "replaceable-bulb": {
    en: "Switch the light off. If the cooled bulb is safely within reach, check its base and wattage before choosing a replacement.",
    ko: "조명을 끄세요. 전구가 식었고 안전하게 손이 닿는다면 기존 전구의 소켓과 소비전력을 확인한 뒤 같은 규격의 교체품을 고르세요.",
    fact: "One replaceable light bulb in my unit isn’t working.",
    request:
      "Could you confirm which replacement bulb fits and whether maintenance can provide it?",
  },
  "fixture-check": {
    en: "Leave the fixture and wiring closed. Ask maintenance to arrange an electrical inspection and confirm any diagnostic fee.",
    ko: "등기구나 배선을 열지 마세요. 관리 담당자에게 전기 점검을 요청하고 점검비가 있는지 확인하세요.",
    fact: "A light fixture in my unit needs to be checked.",
    request:
      "Could you arrange for a qualified electrician to inspect it and confirm any diagnostic fee first?",
  },
  unsureDrain: {
    en: "Tell maintenance which sink or drain is affected, and ask what they need to check before quoting a price.",
    ko: "어느 세면대나 배수구에서 문제가 보이는지 알리고, 견적을 내기 전에 무엇을 점검해야 하는지 물어보세요.",
    fact: "I’m having a plumbing issue in my unit and I’m unsure what needs repair.",
    request:
      "Could maintenance inspect it and provide an itemized estimate for any work?",
  },
  unsureLight: {
    en: "Leave the fixture closed and ask maintenance to identify whether the bulb or the fixture needs attention.",
    ko: "등기구를 열지 말고 전구와 등기구 중 어느 쪽을 확인해야 할지 관리 담당자에게 점검을 요청하세요.",
    fact: "I’m having a lighting issue in my unit and I’m unsure what needs repair.",
    request:
      "Could maintenance check whether this is a bulb or fixture issue and confirm any visit fee?",
  },
};

function selected(scenario: CaRepairScenario, issue: UsGuideInput["issue"]) {
  return scenario === "unsure"
    ? situations[issue === "plumbing" ? "unsureDrain" : "unsureLight"]
    : situations[scenario];
}

export function sanJoseFirstAction(
  scenario: CaRepairScenario,
  issue: UsGuideInput["issue"],
  language: UsGuideInput["language"],
) {
  return selected(scenario, issue)[language];
}

export function sanJoseRepairRequest(
  scenario: CaRepairScenario,
  contact: UsGuideInput["contact"],
  issue: UsGuideInput["issue"],
) {
  const { fact, request } = selected(scenario, issue);
  const opening =
    contact === "refused"
      ? "Hi, I’m following up on the repair request that was declined."
      : contact === "reported"
        ? "Hi, I’m following up on the issue I reported."
        : "Hi,";
  return opening + (contact === "not-yet" ? "\n" : " ") + fact + "\n" + request;
}
