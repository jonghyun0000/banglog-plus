import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { sanJosePrices } from "../../shared/san-jose-prices";
import {
  sanJoseFirstAction,
  type KnownCaRepairScenario,
} from "../../shared/ca-repair";
import {
  basicUsGuide,
  type UsCitation,
  type UsGuideInput,
  type UsGuideResult,
} from "../../shared/us-guide";

const california = "/?lang=en&country=US&state=CA";
const citation: UsCitation = {
  id: "fixture-ca",
  version: "test",
  title: "California source fixture",
  url: "https://leginfo.legislature.ca.gov/",
  scope: "California",
  summary: "Test source for inspection records.",
  jurisdiction: "US-CA",
};
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

async function start(page: Page, plumbing: boolean) {
  await page.goto(california);
  if (plumbing) {
    await button(page, "Check a repair problem").click();
    await button(page, /^Drain or plumbing problem/).click();
  } else {
    await button(page, "A light isn’t working").click();
  }
}

const cases: {
  scenario: KnownCaRepairScenario;
  plumbing: boolean;
  selection: string;
  message: RegExp;
}[] = [
  {
    scenario: "single-sink",
    plumbing: true,
    selection: "Only one sink is clogged or draining slowly",
    message: /one sink/i,
  },
  {
    scenario: "multi-backup",
    plumbing: true,
    selection: "Water is backing up in multiple drains",
    message: /more than one fixture|multiple (drains|fixtures)/i,
  },
  {
    scenario: "replaceable-bulb",
    plumbing: false,
    selection: "One replaceable bulb is out",
    message: /replaceable light bulb|replaceable bulb/i,
  },
  {
    scenario: "fixture-check",
    plumbing: false,
    selection: "The light fixture needs inspection",
    message: /light fixture/i,
  },
];

test.use({ viewport: { width: 390, height: 844 } });

for (const sample of cases) {
  test(`San Jose mobile result for ${sample.scenario}`, async ({
    page,
    context,
    browserName,
  }) => {
    await start(page, sample.plumbing);
    await button(page, sample.selection).click();
    await button(page, "I haven’t reported it").click();
    await expect(
      page.getByText(sample.selection, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /OpenAI/ }),
    ).not.toBeChecked();
    const lookup = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/us/repair-guide",
    );
    await button(page, "Get my guide").click();
    const response = await lookup;
    expect(response.status()).toBe(200);
    const issue = sample.plumbing ? "plumbing" : "electrical";
    expect(response.request().postDataJSON()).toEqual({
      country: "US",
      state: "CA",
      language: "en",
      issue,
      contact: "not-yet",
      danger: false,
      hudHousing: false,
      aiConsent: false,
    });
    await expect(page.locator(".result-first p")).toHaveText(
      sanJoseFirstAction(sample.scenario, issue, "en"),
    );
    const prices = page.getByRole("region", {
      name: "San Jose price references",
    });
    const request = page.getByRole("region", {
      name: "Repair request in English",
    });
    await expect(prices).toBeVisible();
    const firstPriceHeading = await prices.locator("h2").boundingBox();
    expect(firstPriceHeading!.y).toBeLessThan(844);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const expected = sanJosePrices(sample.scenario);
    expect(expected.length).toBeGreaterThan(0);
    expect(expected.length).toBeLessThanOrEqual(3);
    const cards = prices.getByRole("listitem");
    await expect(cards).toHaveCount(expected.length);
    for (const [i, item] of expected.entries()) {
      const card = cards.nth(i);
      await expect(card).toContainText("$" + item.priceUsd);
      await expect(card.getByRole("link").first()).toHaveAttribute(
        "href",
        item.url,
      );
      if (item.localStoreUrl)
        await expect(
          card.getByRole("link", { name: "Local store details" }),
        ).toHaveAttribute("href", item.localStoreUrl);
    }
    const message = request.getByRole("textbox", {
      name: "Edit repair request",
    });
    await expect(message).toHaveAttribute("lang", "en");
    await expect(message).toHaveValue(sample.message);
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const edited = (await message.inputValue()) + " Thank you.";
      await message.fill(edited);
      await button(page, "Copy repair request").click();
      await expect(request.getByRole("status")).toHaveText("Request copied.");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        edited,
      );
    } else {
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: async () => {
              throw new Error("disabled");
            },
          },
        }),
      );
      await button(page, "Copy repair request").click();
      await expect(request.getByRole("status")).toContainText("Copy command");
      await expect(message).toBeFocused();
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

// The model selects from reviewed actions. A ranked first action must appear only
// in the first slot; its matching local fallback would otherwise repeat it later.
test("a consented California guide shows the ranked action once and preserves follow-up citations", async ({
  page,
}) => {
  const sample = cases[0];
  const first = sanJoseFirstAction(sample.scenario, "plumbing", "en");
  const inputs: UsGuideInput[] = [];
  await page.route("**/api/us/repair-guide", (route) => {
    const input: UsGuideInput = route.request().postDataJSON();
    inputs.push(input);
    const basic = basicUsGuide(input);
    const guide: UsGuideResult = {
      ...basic,
      mode: "live",
      model: "test-model",
      firstActionScenario: sample.scenario,
      steps: [
        first,
        basic.steps[1],
        "Keep the inspection record.",
        basic.steps[0],
      ],
      stepSourceIds: [null, null, "fixture-ca", null],
      citations: [citation],
    };
    return route.fulfill({ json: guide });
  });

  await start(page, true);
  await button(page, sample.selection).click();
  await button(page, "I’ve reported it").click();
  const consent = page.getByRole("checkbox", { name: /OpenAI/ });
  await expect(consent).toHaveAccessibleName(/selected symptom/);
  await expect(consent).not.toBeChecked();
  await consent.check();
  await button(page, "Get my guide").click();

  const firstCard = page.locator(".result-first");
  await expect(firstCard.locator("p")).toHaveText(first);
  await expect(firstCard.locator("p")).toBeInViewport();
  await expect(firstCard.getByRole("link")).toHaveCount(0);
  await expect(page.getByText(first, { exact: true })).toHaveCount(1);
  const next = page.locator(".us-steps li");
  await expect(next).toHaveCount(3);
  await expect(next.nth(0)).toHaveText(/Keep the first request/);
  const source = next.nth(1).getByRole("link", { name: "Source 1" });
  await expect(source).toHaveAttribute("href", "#us-source-fixture-ca");
  await expect(next.nth(2)).toHaveText(/Note which drains/);
  await source.click();
  await expect(page.locator("#us-source-fixture-ca")).toBeFocused();
  await expect(page.getByText(/AI prioritized your next steps/)).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "San Jose price references" })
      .getByRole("listitem"),
  ).toHaveCount(sanJosePrices(sample.scenario).length);
  await expect(
    page.getByRole("textbox", { name: "Edit repair request" }),
  ).toHaveValue(/following up[\s\S]*one sink/i);
  expect(inputs).toEqual([
    {
      country: "US",
      state: "CA",
      language: "en",
      issue: "plumbing",
      contact: "reported",
      danger: false,
      hudHousing: false,
      aiConsent: true,
      scenario: sample.scenario,
    },
  ]);

  // The mock still returns the old ranked scenario after the user changes it.
  await button(page, "Edit my selections").click();
  await button(page, "Change symptoms").click();
  await button(page, cases[1].selection).click();
  await expect(consent).not.toBeChecked();
  await consent.check();
  await button(page, "Get my guide").click();
  await expect(firstCard.locator("p")).toHaveText(
    sanJoseFirstAction("multi-backup", "plumbing", "en"),
  );
  await expect(button(page, "Retry source lookup")).toBeVisible();
  await expect(page.getByText(first, { exact: true })).toHaveCount(0);
  await expect(page.locator("#us-source-fixture-ca")).toHaveCount(0);
  expect(inputs[1].scenario).toBe("multi-backup");
});

test("a lost response keeps the local action and retries without the symptom or AI consent", async ({
  page,
}) => {
  const inputs: UsGuideInput[] = [];
  await page.route("**/api/us/repair-guide", (route) => {
    const input: UsGuideInput = route.request().postDataJSON();
    inputs.push(input);
    if (inputs.length === 1) return route.abort("connectionreset");
    const basic = basicUsGuide(input);
    return route.fulfill({
      json: {
        ...basic,
        mode: "sources",
        stepSourceIds: [null, "fixture-ca"],
        citations: [citation],
      },
    });
  });
  await start(page, false);
  await button(page, cases[3].selection).click();
  await button(page, "I’ve reported it").click();
  await page.getByRole("checkbox", { name: /OpenAI/ }).check();
  await button(page, "Get my guide").click();
  const first = sanJoseFirstAction("fixture-check", "electrical", "en");
  const firstCard = page.locator(".result-first");
  const prices = page.getByRole("region", {
    name: "San Jose price references",
  });
  const draft = page.getByRole("textbox", { name: "Edit repair request" });
  await expect(firstCard.locator("p")).toHaveText(first);
  await expect(prices.getByRole("listitem")).toHaveCount(
    sanJosePrices("fixture-check").length,
  );
  await expect(draft).toHaveValue(/light fixture/i);
  await draft.fill("Private draft with my apartment number.");
  await button(page, "Retry source lookup").click();
  await expect(page.getByText(/This guide uses sources/)).toBeVisible();
  await expect(firstCard.locator("p")).toHaveText(first);
  await expect(firstCard.getByRole("link")).toHaveCount(0);
  await expect(
    page.locator(".us-steps li").nth(1).getByRole("link", { name: "Source 1" }),
  ).toHaveAttribute("href", "#us-source-fixture-ca");
  await expect(prices.getByRole("listitem")).toHaveCount(
    sanJosePrices("fixture-check").length,
  );
  await expect(draft).toHaveValue("Private draft with my apartment number.");
  const choices = {
    country: "US",
    state: "CA",
    language: "en",
    issue: "electrical",
    contact: "reported",
    danger: false,
    hudHousing: false,
  };
  expect(inputs).toEqual([
    { ...choices, aiConsent: true, scenario: "fixture-check" },
    { ...choices, aiConsent: false },
  ]);
});

test("changing a restored drain to uncertain drops earlier prices and facts", async ({
  page,
}) => {
  await start(page, true);
  await button(page, cases[0].selection).click();
  await button(page, "I’ve reported it").click();
  const consent = page.getByRole("checkbox", { name: /OpenAI/ });
  await consent.check();
  await page.reload();
  await expect(consent).not.toBeChecked();
  await expect(
    page.getByText(cases[0].selection, { exact: true }),
  ).toBeVisible();
  await button(page, "Change symptoms").click();
  await button(page, "I’m not sure").click();
  if (await button(page, "I’ve reported it").isVisible())
    await button(page, "I’ve reported it").click();
  await expect(consent).not.toHaveAccessibleName(/selected symptom/);
  await consent.check();
  const request = page.waitForRequest("**/api/us/repair-guide");
  await page.route("**/api/us/repair-guide", (route) => {
    const basic = basicUsGuide(route.request().postDataJSON());
    return route.fulfill({
      json: {
        ...basic,
        mode: "live",
        model: "test-model",
        stepSourceIds: ["fixture-ca", null],
        citations: [citation],
      },
    });
  });
  await button(page, "Get my guide").click();
  const input = (await request).postDataJSON();
  expect(input.aiConsent).toBe(true);
  expect(input).not.toHaveProperty("scenario");
  await expect(page.locator(".result-first p")).toHaveText(
    sanJoseFirstAction("unsure", "plumbing", "en"),
  );
  await expect(
    page
      .locator(".us-steps li")
      .first()
      .getByRole("link", { name: "Source 1" }),
  ).toHaveAttribute("href", "#us-source-fixture-ca");
  await expect(
    page.getByText(/AI organized the follow-up steps/),
  ).toBeVisible();
  const prices = page.getByRole("region", {
    name: "San Jose price references",
  });
  await expect(prices.getByRole("link")).toHaveCount(0);
  await expect(prices).toContainText(/no verified San Jose price/);
  await expect(
    page.getByRole("textbox", { name: "Edit repair request" }),
  ).not.toHaveValue(/one sink|multiple drains/i);
});

test("other states do not inherit San Jose prices or a lighting question", async ({
  page,
}) => {
  await page.goto("/?lang=en&country=US&state=NY");
  await button(page, "A light isn’t working").click();
  await button(page, "I haven’t reported it").click();
  await button(page, "Get my guide").click();
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "San Jose price references" }),
  ).toHaveCount(0);
});

test("Korean California guidance includes a follow-up request in English", async ({
  page,
}) => {
  await page.goto("/?lang=ko&country=US&state=CA");
  await button(page, "전구가 고장났어요").click();
  await button(page, "등기구 점검이 필요해요").click();
  await button(page, "이미 알렸어요").click();
  await expect(
    page.getByRole("checkbox", { name: /OpenAI/ }),
  ).toHaveAccessibleName(/증상을 OpenAI/);
  await button(page, "다음 행동 확인하기").click();
  await expect(
    page.getByRole("region", { name: "산호세 가격 참고" }),
  ).toBeVisible();
  const draft = page.getByRole("textbox", { name: "영문 수리 요청문 수정" });
  await expect(draft).toHaveValue(/following up[\s\S]*light fixture/i);
  await expect(
    page.getByRole("button", { name: "영문 요청문 복사" }),
  ).toBeEnabled();
});
