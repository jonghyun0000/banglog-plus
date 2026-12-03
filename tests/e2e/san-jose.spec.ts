import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { sanJosePrices } from "../../shared/san-jose-prices";
import type { CaRepairScenario } from "../../shared/ca-repair";

const california = "/?lang=en&country=US&state=CA";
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
  scenario: CaRepairScenario;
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
    expect(response.request().postDataJSON()).toMatchObject({
      state: "CA",
      aiConsent: false,
    });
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

test("changing a restored drain to uncertain drops earlier prices and facts", async ({
  page,
}) => {
  await start(page, true);
  await button(page, cases[0].selection).click();
  await button(page, "I’ve reported it").click();
  await page.reload();
  await expect(
    page.getByText(cases[0].selection, { exact: true }),
  ).toBeVisible();
  await button(page, "Change symptoms").click();
  await button(page, "I’m not sure").click();
  if (await button(page, "I’ve reported it").isVisible())
    await button(page, "I’ve reported it").click();
  await button(page, "Get my guide").click();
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
