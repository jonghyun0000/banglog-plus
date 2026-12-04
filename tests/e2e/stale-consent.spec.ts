import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

test.use({ viewport: { width: 390, height: 844 } });

// A tab opened before a notice update keeps sending the old consent version.
// The app must tell the user to reload, keep the tab draft, and never restore
// consent on their behalf.
for (const lang of ["ko", "en"] as const)
  test(`a stale notice version asks for a reload and recovers only after consent is given again (${lang})`, async ({
    page,
  }) => {
    const sent: string[] = [];
    let staleTab = true;
    await page.route("**/api/sessions", async (route) => {
      const body = JSON.parse(route.request().postData() ?? "{}");
      if (staleTab) body.consentVersion = "2026-12-02.v8";
      sent.push(body.consentVersion);
      await route.continue({ postData: JSON.stringify(body) });
    });

    await page.goto("/?lang=ko&country=KR");
    for (const label of [
      "전구가 고장났어요",
      "전구 한 개가 켜지지 않아요",
      "지금 위험 신호는 없어요",
      "전구·형광등만 바꿀 수 있어요",
      "집에 원래 있던 시설이에요",
      "아직 연락하지 않았어요",
    ])
      await button(page, label).click();
    await page.getByLabel("추가로 설명할 내용").fill("주방 전구 한 개");
    await button(page, "입력한 내용 확인하기").click();
    if (lang === "en") await button(page, "Switch to English").click();
    const consent = page.locator(".processing-notice").getByRole("checkbox");
    await consent.check();
    await page
      .getByRole("button", {
        name: lang === "en" ? "Get repair guidance" : "수리 가이드 확인하기",
      })
      .click();

    const alert = page.getByRole("alert");
    await expect(alert).toContainText(
      lang === "en"
        ? "The processing notice has changed. Reload the page"
        : "처리 안내가 바뀌었어요. 새로고침한 뒤",
    );
    await expect(consent).not.toBeChecked();
    expect(sent).toEqual(["2026-12-02.v8"]);

    staleTab = false;
    await alert
      .getByRole("button", { name: lang === "en" ? "Reload page" : "새로고침" })
      .click();
    await expect(page.locator(".processing-notice")).toBeVisible();
    await expect(page.getByText(/주방 전구 한 개/).first()).toBeVisible();
    await expect(consent).not.toBeChecked();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await consent.check();
    await page
      .getByRole("button", {
        name: lang === "en" ? "Get repair guidance" : "수리 가이드 확인하기",
      })
      .click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).not.toBe("2026-12-02.v8");
    await expect(page.getByText("처리 안내가 바뀌었어요")).toHaveCount(0);
    await expect(page.locator(".processing-notice")).toHaveCount(0, {
      timeout: 30000,
    });
  });
