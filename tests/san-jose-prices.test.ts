import { describe, expect, it } from "vitest";
import { caScenarios } from "../shared/ca-repair.js";
import { sanJosePrices } from "../shared/san-jose-prices.js";

describe("San Jose price references", () => {
  it("keeps single-fixture clearing separate from conditional main line work", () => {
    const [sink] = sanJosePrices("single-sink");
    const [backup] = sanJosePrices("multi-backup");
    expect(sink.priceUsd).toBe(335);
    expect(sink.scopeEn).toContain("50 ft");
    expect(backup.priceUsd).toBe(445);
    expect(backup.labelEn).toContain("if a plumber confirms");
    expect(backup.scopeEn).toContain("accessible cleanout");
  });

  it("shows bulb pack pricing only for replaceable bulbs and diagnostics only for fixture checks", () => {
    const bulbs = sanJosePrices("replaceable-bulb");
    const diagnostics = sanJosePrices("fixture-check");
    expect(bulbs).toHaveLength(2);
    expect(bulbs[0]).toMatchObject({
      id: "wright-san-jose-a19-e26",
      kind: "product",
      priceUsd: 3.86,
    });
    expect(bulbs[0].labelEn).toContain("one bulb");
    expect(bulbs[0].scopeEn).toContain("San Jose");
    expect(bulbs[1]).toMatchObject({
      kind: "product",
      priceUsd: 4.99,
      localStoreUrl: "https://www.ikea.com/us/en/stores/east-palo-alto/",
    });
    expect(bulbs[1].labelEn).toContain("pack of 2");
    expect(bulbs[1].labelKo).toContain("2개");
    expect(diagnostics.map((price) => price.priceUsd)).toEqual([125, 250]);
    expect(diagnostics.every((price) => price.kind === "service")).toBe(true);
  });

  it("caps each scenario at three sourced offers and withholds prices for an unclear scope", () => {
    expect(sanJosePrices("unsure")).toEqual([]);
    const ids = new Set<string>();
    for (const scenario of caScenarios) {
      const matches = sanJosePrices(scenario);
      expect(matches.length).toBeLessThanOrEqual(3);
      for (const price of matches) {
        expect(ids.has(price.id)).toBe(false);
        ids.add(price.id);
        expect(new URL(price.url).protocol).toBe("https:");
        expect(price.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(price.scopeEn.length).toBeGreaterThan(0);
        expect(price.scopeKo.length).toBeGreaterThan(0);
      }
    }
  });
});
