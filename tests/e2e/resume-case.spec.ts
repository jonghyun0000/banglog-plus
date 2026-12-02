import { expect, test, type Page } from "@playwright/test";
import { openServiceMenu } from "../helpers/service-menu";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

test.use({ viewport: { width: 390, height: 844 } });

async function koreanLighting(page: Page) {
  await page.goto("/?lang=ko&country=KR");
  for (const label of [
    "전구가 고장났어요",
    "전구 한 개가 켜지지 않아요",
    "지금 위험 신호는 없어요",
    "전구·형광등만 바꿀 수 있어요",
    "집에 원래 있던 시설이에요",
    "아직 연락하지 않았어요",
  ]) {
    await button(page, label).click();
  }
}

test("refresh restores a lighting review and its masked note, dropping the lease and processing consent", async ({
  page,
}) => {
  await koreanLighting(page);
  await page
    .getByLabel("추가로 설명할 내용")
    .fill("주방 전구 한 개 010-1234-5678");
  await page.getByText("발견 기록·계약 특약 (선택)", { exact: true }).click();
  await page.locator("#resume-contract").fill("가상의 민감한 계약 문장");
  await button(page, "입력한 내용 확인하기").click();
  const image = await page.evaluate(
    () => document.createElement("canvas").toDataURL().split(",")[1],
  );
  await page
    .getByLabel("문제 사진 선택", { exact: true })
    .setInputFiles({
      name: "case.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    });
  await expect(page.getByAltText("첨부한 문제 사진 1")).toBeVisible();
  const consent = page.locator(".processing-notice").getByRole("checkbox");
  await consent.check();
  const stored = await page.evaluate(() =>
    sessionStorage.getItem("banglog-plus.case-draft.v1.kr"),
  );
  expect(stored).toContain("주방 전구 한 개");
  expect(stored).not.toMatch(
    /010-1234-5678|가상의 민감한 계약 문장|data:image|case\.png/,
  );
  await page.reload();
  await expect(
    page.getByText("이 탭에서 작성하던 사례를 복원했어요.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText(/주방 전구 한 개.*가림/).first()).toBeVisible();
  await expect(consent).not.toBeChecked();
  await expect(page.getByAltText("첨부한 문제 사진 1")).toHaveCount(0);
  await expect(button(page, "사진")).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("추가로 설명할 내용")).toHaveValue(
    "주방 전구 한 개 [연락처 가림]",
  );
  await page.goForward();
  await expect(consent).not.toBeChecked();
  await button(page, "계약 특약 원문").click();
  await expect(page.locator("#resume-contract")).toBeVisible();
  await expect(page.locator("#resume-contract")).toHaveValue("");
  await button(page, "작성본 삭제").click();
  await button(page, "작성본 지우기").click();
  await expect(page.locator(".home")).toBeVisible();
  await page.goBack();
  await expect(
    page.getByText("이 탭에서 작성하던 사례를 복원했어요.", { exact: false }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem("banglog-plus.case-draft.v1.kr"),
    ),
  ).toBeNull();
});

test("an invalid draft does not turn the previous lighting answers into a mold case", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "전구가 고장났어요").click();
  await button(page, "전구 한 개가 켜지지 않아요").click();
  await page.evaluate(() =>
    sessionStorage.setItem("banglog-plus.case-draft.v1.kr", "{}"),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "어떤 문제가 생겼나요?" }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "어떤 문제가 생겼나요?" }),
  ).toBeVisible();
});

test("New York choices survive reload, browser back and an account-page reload without restoring AI consent", async ({
  page,
}) => {
  await page.goto("/?lang=en&country=US&state=NY");
  await button(page, "Check a repair problem").click();
  await button(page, /^No heat or hot water/).click();
  await button(page, "I’ve reported it").click();
  const heading = page.getByRole("heading", { name: "Review your answers" });
  const housing = page.getByRole("checkbox", {
    name: /I live in traditional public housing/,
  });
  const ai = page.getByRole("checkbox", {
    name: /Use AI for a tailored guide/,
  });
  await housing.check();
  await ai.check();
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(
    page.getByText("New York", { exact: true }).first(),
  ).toBeVisible();
  await expect(housing).toBeChecked();
  await expect(ai).not.toBeChecked();
  await page.goBack();
  await expect(button(page, "I’ve reported it")).toBeVisible();
  await page.goForward();
  await expect(housing).toBeChecked();
  await (
    await openServiceMenu(page, "en")
  )
    .getByRole("link", { name: /my South Korea records/i })
    .click();
  await expect(page).toHaveURL(/account=1/);
  await page.reload();
  await button(page, "Go back").click();
  await expect(heading).toBeVisible();
  await expect(housing).toBeChecked();
  await expect(ai).not.toBeChecked();
});
