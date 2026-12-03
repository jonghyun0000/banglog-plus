import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openServiceMenu } from "../helpers/service-menu";
import {
  basicUsGuide,
  type UsGuideInput,
  type UsGuideResult,
} from "../../shared/us-guide";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

async function selectIssue(page: Page) {
  await button(page, "Check a repair problem").click();
  await button(page, /^No heat or hot water/).click();
  await button(page, "I’ve reported it").click();
  await expect(
    page.getByRole("heading", { name: "Review your answers" }),
  ).toBeVisible();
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
    page.getByRole("button", { name: "Check a repair problem" }),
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
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /Rental repairs\.\s*What comes next\?/,
    );
    await expect(button(page, "Check a repair problem")).toBeInViewport();
    await expect(button(page, /^No heat or hot water/)).toHaveCount(0);
    await expect(page.getByRole("combobox")).toHaveCount(1);
    await audit();
    await page.getByLabel(/immediate danger/).check();
    await expect(page.getByRole("link", { name: "Call 911" })).toHaveAttribute(
      "href",
      "tel:911",
    );
    await expect(
      page.getByRole("button", { name: "Get my guide" }),
    ).toHaveCount(0);
    await expect(button(page, "Check a repair problem")).toBeHidden();
    expect(payloads).toHaveLength(0);
    await audit();
    await page.getByLabel(/immediate danger/).uncheck();
    await button(page, "Check a repair problem").click();
    await expect(
      page.getByRole("heading", { name: "What happened?" }),
    ).toBeVisible();
    await expect(button(page, "I’ve reported it")).toHaveCount(0);
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await audit();
    await button(page, /^No heat or hot water/).click();
    await expect(
      page.getByRole("heading", {
        name: "Have you contacted the landlord or manager?",
      }),
    ).toBeVisible();
    await audit();
    await button(page, "I’ve reported it").click();
    await expect(
      page.getByRole("heading", { name: "Review your answers" }),
    ).toBeVisible();
    await expect(
      page.getByLabel(/traditional public housing/),
    ).not.toBeChecked();
    await expect(
      page.getByLabel(/Send my state, issue, contact status/),
    ).not.toBeChecked();
    await page.getByLabel(/immediate danger/).check();
    await expect(page.getByRole("link", { name: "Call 911" })).toHaveAttribute(
      "href",
      "tel:911",
    );
    await expect(button(page, "Get my guide")).toBeHidden();
    expect(payloads).toHaveLength(0);
    await page.getByLabel(/immediate danger/).uncheck();
    await audit();
    await button(page, "Get my guide").click();
    await expect(
      page.getByRole("heading", { name: "Your next steps" }),
    ).toBeVisible();
    for (const name of ["Do this first", "Who to contact", "Contact status"]) {
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
    }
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
    await expect(
      page.getByRole("heading", { name: "Review your answers" }),
    ).toBeVisible();
    await button(page, "Banglog Plus home").click();
    await page.getByLabel("State where you rent").selectOption("TX");
    await selectIssue(page);
    await button(page, "Get my guide").click();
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
    page.getByText("We couldn’t fetch the sources", { exact: false }),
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
  await button(page, "Change state").click();
  await page.getByLabel("State where you rent").selectOption("NY");
  await selectIssue(page);
  await page.getByLabel(/traditional public housing/).check();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(sources.locator('a[href*="nysenate.gov"]')).toBeVisible();
  await expect(sources.locator('a[href*="ecfr.gov"]')).toBeVisible();
  await expect(sources.locator('a[href*="ca.gov"]')).toHaveCount(0);
});

test("the Korean-language US lighting shortcut sends the selected jurisdiction and explicit housing and AI choices", async ({
  page,
}) => {
  const inputs: UsGuideInput[] = [];
  await page.route("**/api/us/repair-guide", async (route) => {
    const input = route.request().postDataJSON();
    inputs.push(input);
    await route.fulfill({ json: basicUsGuide(input) });
  });
  await page.goto("/");
  await button(page, "미국").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /집에 문제가 생기면,\s*어디에 알려야 할까요\?/,
  );
  await page.getByLabel("임대주택이 있는 주").selectOption("NY");
  await button(page, "전구가 고장났어요").click();
  await expect(page.getByRole("link", { name: /119/ })).toHaveCount(0);
  await button(page, "아직 알리지 않았어요").click();
  const housing = page.getByRole("checkbox", { name: /Section 8/ });
  const consent = page.getByRole("checkbox", { name: /OpenAI/ });
  await expect(housing).not.toBeChecked();
  await expect(consent).not.toBeChecked();
  await housing.check();
  await consent.check();
  await button(page, "다음 행동 확인하기").click();
  await expect(
    page.getByRole("heading", { name: "다음에 할 일", exact: true }),
  ).toBeVisible();
  expect(inputs).toEqual([
    {
      country: "US",
      state: "NY",
      language: "ko",
      issue: "electrical",
      contact: "not-yet",
      danger: false,
      hudHousing: true,
      aiConsent: true,
    },
  ]);
});

test("editing a case keeps its housing status, while starting again requests fresh selections", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await selectIssue(page);
  const housing = page.getByLabel(/traditional public housing/);
  const consent = page.getByLabel(/Send my state, issue, contact status/);
  await housing.check();
  await button(page, "Change state").click();
  await selectIssue(page);
  await expect(housing).toBeChecked();
  for (const shortcut of [false, true]) {
    await housing.check();
    await consent.check();
    await button(page, "Banglog Plus home").click();
    if (shortcut) {
      await button(page, "A light isn’t working").click();
      await button(page, "One replaceable bulb is out").click();
      await button(page, "I haven’t reported it").click();
    } else {
      await selectIssue(page);
    }
    await expect(housing).not.toBeChecked();
    await expect(consent).not.toBeChecked();
  }
});

test("browser navigation and review edits submit the corrected selections once", async ({
  page,
}) => {
  const inputs: UsGuideInput[] = [];
  await page.route("**/api/us/repair-guide", (route) => {
    const input = route.request().postDataJSON() as UsGuideInput;
    inputs.push(input);
    return route.fulfill({ json: basicUsGuide(input) });
  });
  await page.goto("/?lang=en");
  await selectIssue(page);
  await page.goBack();
  await expect(button(page, "I’ve reported it")).toBeVisible();
  await page.goForward();
  const review = page.getByRole("heading", { name: "Review your answers" });
  await expect(review).toBeVisible();
  const consent = page.getByLabel(/Send my state, issue, contact status/);
  await consent.check();
  await button(page, "Change issue").click();
  await button(page, /^Water leak/).click();
  await button(page, "I haven’t reported it").click();
  await expect(review).toBeVisible();
  await expect(consent).not.toBeChecked();
  await button(page, "Change contact status").click();
  await button(page, "They declined the repair request").click();
  await expect(review).toBeVisible();
  expect(inputs).toHaveLength(0);
  await button(page, "Get my guide").click();
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  expect(inputs).toHaveLength(1);
  expect(inputs[0]).toMatchObject({
    state: "CA",
    issue: "leak",
    contact: "refused",
    aiConsent: false,
  });
});

test("a cancelled California guide cannot replace a later New York result", async ({
  page,
}) => {
  let release!: () => void;
  const delayed = new Promise<void>((done) => {
    release = done;
  });
  let finished!: () => void;
  const delivered = new Promise<void>((done) => {
    finished = done;
  });
  await page.route("**/api/us/repair-guide", async (route) => {
    const input = route.request().postDataJSON() as UsGuideInput;
    if (input.state === "CA") {
      await delayed;
      try {
        await route.fulfill({ json: exampleGuide(input) });
      } finally {
        finished();
      }
    } else {
      await route.fulfill({ json: basicUsGuide(input) });
    }
  });
  await page.goto("/?lang=en");
  await selectIssue(page);
  const firstRequest = page.waitForRequest("**/api/us/repair-guide");
  await button(page, "Get my guide").click();
  await firstRequest;
  try {
    await button(page, "Banglog Plus home").click();
    await page.getByLabel("State where you rent").selectOption("NY");
    await selectIssue(page);
    await button(page, "Get my guide").click();
    await expect(
      page.getByRole("link", { name: "HUD housing resources for New York" }),
    ).toBeVisible();
  } finally {
    release();
  }
  await delivered;
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "HUD housing resources for New York" }),
  ).toBeVisible();
  await expect(page.getByText("California source fixture")).toHaveCount(0);
});
