import { describe, expect, it } from "vitest";
import type { CaRepairScenario } from "../shared/ca-repair";
import type { UsGuideInput } from "../shared/us-guide";
import {
  sanJoseFirstAction,
  sanJoseRepairRequest,
} from "../src/features/jurisdiction/san-jose-request";

const cases: [CaRepairScenario, UsGuideInput["issue"], RegExp, RegExp][] = [
  ["single-sink", "plumbing", /one sink/, /more than one|main line/],
  [
    "multi-backup",
    "plumbing",
    /backing up at more than one/,
    /main line|sewer line is blocked/,
  ],
  [
    "replaceable-bulb",
    "electrical",
    /one replaceable light bulb/i,
    /already replaced|wiring is damaged/,
  ],
  [
    "fixture-check",
    "electrical",
    /light fixture.*checked/,
    /new bulb|already replaced|failed ballast/,
  ],
  ["unsure", "plumbing", /plumbing issue/, /backing up|one sink/],
  ["unsure", "electrical", /lighting issue/, /already replaced|needs rewiring/],
];

describe("San Jose English repair request", () => {
  it.each(cases)(
    "keeps only the stated facts for %s / %s",
    (scenario, issue, text, unconfirmed) => {
      const first = sanJoseRepairRequest(scenario, "not-yet", issue);
      expect(first).toMatch(text);
      expect(first).not.toMatch(unconfirmed);
      expect(first).not.toMatch(/already reported|following up|\$[0-9]/i);
      const followup = sanJoseRepairRequest(scenario, "reported", issue);
      expect(followup).toMatch(/issue I reported/);
      expect(followup).not.toMatch(/declined/);
      const refusal = sanJoseRepairRequest(scenario, "refused", issue);
      expect(refusal).toMatch(/request that was declined/);
      expect(refusal).toMatch(text);
    },
  );

  it("separates the first safe next step for each local scenario", () => {
    expect(sanJoseFirstAction("multi-backup", "plumbing", "en")).toMatch(
      /Stop using the affected fixtures/,
    );
    expect(sanJoseFirstAction("single-sink", "plumbing", "en")).toMatch(
      /that drain/,
    );
    expect(sanJoseFirstAction("replaceable-bulb", "electrical", "en")).toMatch(
      /base and wattage/,
    );
    expect(sanJoseFirstAction("fixture-check", "electrical", "en")).toMatch(
      /Leave the fixture and wiring closed/,
    );
    expect(sanJoseFirstAction("unsure", "plumbing", "ko")).toMatch(/배수구/);
    expect(sanJoseFirstAction("unsure", "electrical", "ko")).toMatch(/등기구/);
  });
});
