import { expect, test } from "@playwright/test";

for (const language of ["ko", "en"] as const) {
  test(`header fits a 320px screen at double text size (${language})`, async ({
    page,
  }) => {
    const en = language === "en";
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/?lang=${language}`);
    await page.addStyleTag({ content: ":root { font-size: 32px; }" });
    const menu = page.getByRole("button", {
      name: en ? "Menu" : "메뉴",
      exact: true,
    });
    await expect(menu).toBeVisible();
    const layout = await menu.evaluate((button) => {
      const header = button.closest("header")!;
      const bounds = header.getBoundingClientRect();
      return {
        fits: document.documentElement.scrollWidth === innerWidth,
        controlsInside: [...header.querySelectorAll("button")].every(
          (control) => {
            const box = control.getBoundingClientRect();
            return (
              box.left >= 0 &&
              box.right <= innerWidth &&
              box.top >= bounds.top &&
              box.bottom <= bounds.bottom
            );
          },
        ),
      };
    });
    expect(layout).toEqual({ fits: true, controlsInside: true });
    await menu.click();
    const panel = page.getByRole("navigation", {
      name: en ? "Service menu" : "서비스 메뉴",
    });
    const bounds = await panel.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
  });
}

test("a failed photo preserves existing and valid new photos in order", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "우리 집 수리 문제 확인하기" })
    .click();
  await page.getByRole("button", { name: /보일러가 고장 났어요/ }).click();
  const review = page.getByRole("button", { name: "입력한 내용 확인하기" });
  for (let step = 0; step < 8 && !(await review.isVisible()); step++) {
    await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  await review.click();
  await expect(page.getByText("JPG·PNG·WebP, 한 장당 15MB 이하")).toBeVisible();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 30;
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const photo = {
    name: "first.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  };
  const upload = page.getByLabel("문제 사진 선택");
  await upload.setInputFiles(photo);
  await expect(page.getByAltText("첨부한 문제 사진 1")).toBeVisible();
  const consent = page.locator("label.photo-consent input");
  await consent.check();
  await upload.setInputFiles([
    { ...photo, name: "broken.png", buffer: Buffer.from("unreadable photo") },
    { ...photo, name: "second.png" },
    { ...photo, name: "third.png" },
    { ...photo, name: "over-limit.png" },
  ]);
  const alert = page.locator(".photo-upload").getByRole("alert");
  await expect(alert).toContainText("broken.png");
  await expect(alert).toContainText("사진을 읽지 못했어요");
  await expect(alert).toContainText("나머지 1장");
  await expect(page.locator(".photo-previews img")).toHaveCount(3);
  await expect(upload).toBeDisabled();
  await expect(consent).not.toBeChecked();
  await page.getByRole("button", { name: "사진 2 삭제" }).click();
  await expect(page.locator(".photo-previews img")).toHaveCount(2);
  await expect(upload).toBeEnabled();
});
