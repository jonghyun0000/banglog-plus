import type { CaRepairScenario } from "../../../shared/ca-repair";
import type { UsGuideInput } from "../../../shared/us-guide";

const situations = {
  "single-sink": {
    fact: "Water isn’t draining properly from one sink in my unit.",
    request:
      "Could you arrange a drain inspection and let me know whether there is a fee for the visit?",
  },
  "multi-backup": {
    fact: "Water is backing up at more than one fixture in my unit.",
    request:
      "Could you arrange a prompt inspection and tell me when maintenance can come?",
  },
  "replaceable-bulb": {
    fact: "One replaceable light bulb in my unit isn’t working.",
    request:
      "Could you confirm which replacement bulb fits and whether maintenance can provide it?",
  },
  "fixture-check": {
    fact: "A light fixture in my unit needs to be checked.",
    request:
      "Could you arrange for a qualified electrician to inspect it and confirm any diagnostic fee first?",
  },
  unsureDrain: {
    fact: "I’m having a plumbing issue in my unit and I’m unsure what needs repair.",
    request:
      "Could maintenance inspect it and provide an itemized estimate for any work?",
  },
  unsureLight: {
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
