export const caScenarios = [
  "single-sink",
  "multi-backup",
  "replaceable-bulb",
  "fixture-check",
  "unsure",
] as const;

export type CaRepairScenario = (typeof caScenarios)[number];

export function isCaRepairIssue(state: string, issue: string) {
  return state === "CA" && (issue === "plumbing" || issue === "electrical");
}

export function isScenarioForIssue(issue: string, scenario: CaRepairScenario) {
  if (issue === "plumbing")
    return ["single-sink", "multi-backup", "unsure"].includes(scenario);
  if (issue === "electrical")
    return ["replaceable-bulb", "fixture-check", "unsure"].includes(scenario);
  return false;
}
