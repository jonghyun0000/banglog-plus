import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openServiceMenu } from "../helpers/service-menu";
import {
  basicUsGuide,
  type UsGuideInput,
  type UsGuideResult,
} from "../../shared/us-guide";

async function selectIssue(page: Page) {
  await page.getByLabel("What happened?").selectOption("heat");
  await page
    .getByLabel("Have you contacted the landlord or manager?")
    .selectOption("reported");
}

// Fixed test response to verify UI citation mapping without a live model or database.
function exampleGuide(input: UsGuideInput): UsGuideResult {
  const guide = basicUsGuide(input);
  if (input.state !== "CA") return guide;
  return {
    ...guide,
    mode: "sources",
    stepSourceIds: [null, "fixture-ca"],
    citations: [
      {
        id: "fixture-ca",
        version: "fixture",
        title: "California source fixture",
        url: "https://leginfo.legislature.ca.gov/",
        scope: "California only.",
        summary: "Example source summary.",
        jurisdiction: "US-CA",
      },
    ],
  };
}

test("English uses California by default, while an explicit Korean guide choice survives language changes and reloads", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "한국", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByLabel("State where you rent")).toHaveValue("CA");
  await page.reload();
  await expect(page.getByLabel("State where you rent")).toHaveValue("CA");
  await page.getByRole("button", { name: "South Korea", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "South Korea", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "한국어로 전환" }).click();
  await expect(
    page.getByRole("heading", { name: "집 수리비, 누가 부담하나요?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "South Korea", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("State where you rent")).toHaveCount(0);
});

test("US entered in Korean allows all states and DC, and an unknown state persists across languages", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "미국", exact: true }).click();
  const state = page.getByLabel("임대주택이 있는 주");
  await expect(state).toHaveValue("");
  await expect(state.locator("option")).toHaveCount(54);
  await state.selectOption("DC");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByLabel("State where you rent")).toHaveValue("DC");
  await page.getByLabel("State where you rent").selectOption("unknown");
  await page.reload();
  await expect(page.getByLabel("State where you rent")).toHaveValue("unknown");
  const menu = await openServiceMenu(page, "en");
  await menu.getByRole("link", { name: /my South Korea records/i }).click();
  await expect(
    page.getByText("South Korea · Your account and saved Korean repair guides"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "U.S. rental repair guide" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Banglog Plus home" }).click();
  await expect(page.getByLabel("State where you rent")).toHaveValue("unknown");
  await page.reload();
  await expect(page.getByLabel("State where you rent")).toHaveValue("unknown");
  await expect(page.getByRole("link", { name: /119/ })).toHaveCount(0);
});

for (const [width, height] of [
  [360, 640],
  [390, 844],
  [1440, 900],
]) {
  test(`English US scope, citations, accessibility and re-selection at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const payloads: UsGuideInput[] = [];
    await page.route("**/api/us/repair-guide", (route) => {
      const input = route.request().postDataJSON() as UsGuideInput;
      payloads.push(input);
      return route.fulfill({ json: exampleGuide(input) });
    });
    await page.goto("/?lang=en");
    await expect(page.getByLabel("State where you rent")).toHaveValue("CA");
    const audit = async () => {
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    };
    await audit();
    await page.getByLabel(/immediate danger/).check();
    await expect(page.getByRole("link", { name: "Call 911" })).toHaveAttribute(
      "href",
      "tel:911",
    );
    await expect(
      page.getByRole("button", { name: "Get my guide" }),
    ).toHaveCount(0);
    await audit();
    await page.getByLabel(/immediate danger/).uncheck();
    await selectIssue(page);
    await page.getByRole("button", { name: "Get my guide" }).click();
    await expect(
      page.getByRole("heading", { name: "Your next steps" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Source 1", exact: true }),
    ).toHaveAttribute("href", "#us-source-fixture-ca");
    await expect(
      page.getByRole("link", { name: /California source fixture/ }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Source 1", exact: true }).click();
    await expect(page.locator("#us-source-fixture-ca")).toBeFocused();
    await expect(
      page.getByRole("heading", { name: "Your next steps" }),
    ).toBeVisible();
    await audit();
    await page.goBack();
    await expect(page.getByLabel("What happened?")).toHaveValue("heat");
    await page.getByLabel("State where you rent").selectOption("TX");
    await page.getByRole("button", { name: "Get my guide" }).click();
    await expect(
      page.getByRole("link", { name: "HUD housing resources for Texas" }),
    ).toBeVisible();
    await expect(page.getByText("California source fixture")).toHaveCount(0);
    expect(
      payloads.map((p) => [p.country, p.state, p.language, p.aiConsent]),
    ).toEqual([
      ["US", "CA", "en", false],
      ["US", "TX", "en", false],
    ]);
  });
}

test("wrong-state responses and unreachable API fall back to selected state with no borrowed legal claims", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await page.getByLabel("State where you rent").selectOption("NY");
  await selectIssue(page);
  await page.route("**/api/us/repair-guide", (route) =>
    route.fulfill({
      json: exampleGuide({ ...route.request().postDataJSON(), state: "CA" }),
    }),
  );
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(
    page.getByRole("link", { name: "HUD housing resources for New York" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sources for this guide" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Edit my selections" }).click();
  await page.unroute("**/api/us/repair-guide");
  await page.route("**/api/us/repair-guide", (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(
    page.getByText("No source-backed guidance", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Record which rooms", { exact: false }),
  ).toBeVisible();
});

test("official reading links stay scoped when DB guidance is unavailable", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await page.route("**/api/us/repair-guide", (route) => route.abort("failed"));
  await selectIssue(page);
  await page.getByRole("button", { name: "Get my guide" }).click();
  const sources = page.getByRole("region", {
    name: "Read the official legal texts",
  });
  await expect(sources.locator('a[href*="1941.1"]').first()).toBeVisible();
  await expect(sources.locator('a[href*="1942"]').first()).toBeVisible();
  await expect(sources.locator('a[href*="ecfr.gov"]')).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Sources for this guide" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Edit my selections" }).click();
  await page.getByLabel("State where you rent").selectOption("NY");
  await page.getByLabel(/traditional public housing/).check();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(sources.locator('a[href*="nysenate.gov"]')).toBeVisible();
  await expect(sources.locator('a[href*="ecfr.gov"]')).toBeVisible();
  await expect(sources.locator('a[href*="ca.gov"]')).toHaveCount(0);
});
