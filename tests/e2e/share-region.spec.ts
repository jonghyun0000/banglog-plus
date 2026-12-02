import { test, expect, type Page } from "@playwright/test";
import { openServiceMenu } from "../helpers/service-menu";

async function copyFromMenu(page: Page, language: "ko" | "en") {
  const en = language === "en";
  const menu = await openServiceMenu(page, language);
  await menu
    .getByRole("button", {
      name: en ? "Share this guide" : "이 지역 가이드 공유",
      exact: true,
    })
    .click();
  await expect(menu.getByRole("status")).toHaveText(
    en ? "Guide link copied." : "이 지역 가이드 링크를 복사했어요.",
  );
  return page.evaluate(() => navigator.clipboard.readText());
}

test("sharing a guide preserves locale and jurisdiction for a fresh visitor and overrides a returning visitor’s old region", async ({
  browser,
  context,
  page,
}, testInfo) => {
  const baseURL = testInfo.project.use.baseURL!;
  await page.setViewportSize({ width: 360, height: 640 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.goto("/?lang=en");
  await page.getByLabel("State where you rent").selectOption("NY");
  const ny = new URL(await copyFromMenu(page, "en"));
  expect(ny.href).toBe(baseURL + "/?lang=en&country=US&state=NY");
  await expect(page).toHaveURL(ny.href);
  const recipient = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    const receiver = await recipient.newPage();
    await receiver.goto(ny.href);
    await expect(receiver.locator("html")).toHaveAttribute("lang", "en");
    await expect(receiver.getByLabel("State where you rent")).toHaveValue("NY");
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "South Korea", exact: true })
      .click();
    const korea = await copyFromMenu(page, "en");
    expect(korea).toBe(baseURL + "/?lang=en&country=KR");
    await receiver.goto(korea);
    await expect(
      receiver.getByRole("button", { name: "South Korea", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(receiver.getByRole("combobox")).toHaveCount(0);
    await receiver.reload();
    await expect(
      receiver.getByRole("heading", { name: "Home repairs. Who pays?" }),
    ).toBeVisible();
    await receiver.goto("/");
    await expect(
      receiver.getByRole("button", { name: "South Korea", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await receiver.goto("/?lang=ko&country=US&state=DC");
    await expect(receiver.locator("html")).toHaveAttribute("lang", "ko");
    await expect(receiver.getByLabel("임대주택이 있는 주")).toHaveValue("DC");
  } finally {
    await recipient.close();
  }
});

test("the share sheet receives only guide settings; cancel does not copy the link", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (payload: ShareData) => {
        document.documentElement.dataset.shared = JSON.stringify(payload);
        throw new DOMException("Canceled", "AbortError");
      },
    });
  });
  await page.goto(
    "/?lang=ko&country=US&state=other&note=private-draft#private",
  );
  await page
    .getByRole("button", { name: "우리 집 수리 문제 확인하기" })
    .click();
  const menu = await openServiceMenu(page);
  await menu.getByRole("button", { name: "이 지역 가이드 공유" }).click();
  expect(
    await page.evaluate(() =>
      JSON.parse(document.documentElement.dataset.shared!),
    ),
  ).toEqual({
    title: "방로그 Plus",
    url: testInfo.project.use.baseURL + "/?lang=ko&country=US&state=other",
  });
  await expect(menu.getByRole("status")).toHaveCount(0);
  await expect(menu.getByRole("textbox")).toHaveCount(0);
});

test("manual copy still works when sharing and clipboard are denied; invalid states require a choice", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async () => {
        throw new DOMException("Unavailable", "NotAllowedError");
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new DOMException("Unavailable", "NotAllowedError");
        },
      },
    });
  });
  await page.goto("/?lang=en&country=US&state=invalid");
  const state = page.getByLabel("State where you rent");
  await expect(state).toHaveValue("");
  await state.selectOption("unknown");
  const menu = await openServiceMenu(page, "en");
  await menu.getByRole("button", { name: "Share this guide" }).click();
  const field = menu.getByRole("textbox", {
    name: "Select and copy this guide link",
  });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(
    testInfo.project.use.baseURL + "/?lang=en&country=US&state=unknown",
  );
});

test("in-app back and forward keep the address consistent with the currently chosen state", async ({
  page,
}, testInfo) => {
  await page.goto("/?lang=en&country=US&state=CA");
  await page
    .getByRole("button", { name: "Check a repair problem", exact: true })
    .click();
  await page.getByRole("button", { name: /^No heat or hot water/ }).click();
  await page
    .getByRole("button", { name: "Banglog Plus home", exact: true })
    .click();
  await page.getByLabel("State where you rent").selectOption("NY");
  const chosen = testInfo.project.use.baseURL + "/?lang=en&country=US&state=NY";
  await expect(page).toHaveURL(chosen);
  await page.goBack();
  await expect(page).toHaveURL(chosen);
  await page.goForward();
  await expect(page.getByLabel("State where you rent")).toHaveValue("NY");
  await expect(page).toHaveURL(chosen);
});
