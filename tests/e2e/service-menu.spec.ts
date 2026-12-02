import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openServiceMenu } from "../helpers/service-menu";

test("the mobile Korean menu opens the original Banglog in a separate tab without disturbing an answer", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "전구가 고장났어요", exact: true })
    .click();
  await page
    .getByRole("button", { name: "전구 한 개가 켜지지 않아요", exact: true })
    .click();
  const concern = page.getByLabel("위험 신호 직접 입력");
  await concern.fill("스위치 주변에서 소리가 났어요");
  const menu = await openServiceMenu(page);
  const opener = page.getByRole("button", { name: "메뉴", exact: true });
  const original = menu.getByRole("link", { name: /방로그로 이동/ });
  await expect(original).toHaveAttribute(
    "href",
    "https://banglog-puce.vercel.app/",
  );
  await expect(original).toHaveAttribute("target", "_blank");
  // Test the browsing context without depending on the external site's network.
  await context.route("https://banglog-puce.vercel.app/", (r) =>
    r.fulfill({ contentType: "text/html", body: "<title>Banglog</title>" }),
  );
  const popup = page.waitForEvent("popup");
  await original.click();
  const opened = await popup;
  await expect(opened).toHaveURL("https://banglog-puce.vercel.app/");
  expect(await opened.evaluate(() => window.opener === null)).toBe(true);
  await opened.close();
  await expect(concern).toHaveValue("스위치 주변에서 소리가 났어요");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await openServiceMenu(page);
  await menu
    .getByRole("button", { name: "개인정보 안내", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "수선 기록장은 이 기기에만 보관해요" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "뒤로가기", exact: true }).click();
  await expect(concern).toHaveValue("스위치 주변에서 소리가 났어요");
});

test("the English mobile menu keeps the US form and jurisdiction when dismissed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?lang=en");
  const state = page.getByLabel("State where you rent");
  await state.selectOption("NY");
  await page
    .getByRole("button", { name: "Check a repair problem", exact: true })
    .click();
  await page.getByRole("button", { name: /^No heat or hot water/ }).click();
  const contactQuestion = page.getByRole("heading", {
    name: "Have you contacted the landlord or manager?",
  });
  await expect(contactQuestion).toBeVisible();
  let statusRequests = 0;
  await page.route("**/api/status", async (route) => {
    statusRequests++;
    if (statusRequests === 1) await route.fulfill({ status: 503, body: "{}" });
    else await route.continue();
  });
  const menu = await openServiceMenu(page, "en");
  await expect(
    menu.getByRole("link", { name: /Open Banglog/ }),
  ).toHaveAttribute("href", "https://banglog-puce.vercel.app/");
  await expect(
    menu.getByRole("link", { name: "My South Korea records" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(statusRequests).toBe(0);
  await menu
    .getByRole("button", { name: "Check connection status", exact: true })
    .click();
  await expect(menu.getByRole("alert")).toContainText(
    "Couldn’t check the server status",
  );
  const recovered = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/status" && r.ok(),
  );
  await menu
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  const health = await (await recovered).json();
  await expect(
    menu.getByText("v" + health.version, { exact: true }),
  ).toBeVisible();
  expect(statusRequests).toBe(2);
  await page.mouse.click(2, 2);
  await expect(menu).toBeHidden();
  await expect(contactQuestion).toBeVisible();
  await page
    .getByRole("button", { name: "I’ve reported it", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Review your answers" }),
  ).toBeVisible();
  await expect(
    page.getByText("No heat or hot water", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/New York/).first()).toBeVisible();
});

test("keyboard navigation in the service menu returns focus on Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "메뉴", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("navigation", {
    name: "서비스 메뉴",
    exact: true,
  });
  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole("link", { name: "공개 관리자 화면" }),
  ).toHaveAttribute("href", "/admin");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(
    menu.getByRole("button", { name: "로그인해서 내 기록 보기", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});
