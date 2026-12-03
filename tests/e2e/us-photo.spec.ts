import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { basicUsGuide, type UsGuideInput } from "../../shared/us-guide";
import type { UsPhotoInput, UsPhotoResult } from "../../shared/us-photo";

test.use({ viewport: { width: 360, height: 740 } });
const consent = (page: Page) =>
  page.getByRole("checkbox", {
    name: /Send this photo for AI observation|이 사진을 AI 관찰용으로/,
  });
const submit = (page: Page) =>
  page.getByRole("button", { name: /^(Get my guide|다음 행동 확인하기)$/ });
const preview = (page: Page) =>
  page.getByAltText(/^(Selected repair photo|선택한 문제 부위 사진)$/);

async function start(page: Page, ko = false) {
  await page.goto("/?lang=" + (ko ? "ko" : "en") + "&country=US&state=CA");
  await page
    .getByRole("button", {
      name: ko ? "전구가 고장났어요" : "A light isn’t working",
    })
    .click();
  await page
    .getByRole("button", {
      name: ko
        ? "등기구 점검이 필요해요"
        : "The light fixture needs inspection",
    })
    .click();
  await page
    .getByRole("button", { name: ko ? "이미 알렸어요" : "I’ve reported it" })
    .click();
}

async function attach(page: Page) {
  const content = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1500;
    canvas.height = 300;
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('.us-photo-review input[type="file"]').setInputFiles({
    name: "private-address-photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(content, "base64"),
  });
  await expect(preview(page)).toBeVisible();
  expect(
    await preview(page).evaluate(
      (element) => (element as HTMLImageElement).naturalWidth,
    ),
  ).toBe(1024);
}

function mockGuide(page: Page, inputs: UsGuideInput[], failFirst = false) {
  return page.route("**/api/us/repair-guide", (route) => {
    const input = route.request().postDataJSON();
    inputs.push(input);
    if (failFirst && inputs.length === 1) return route.abort("connectionreset");
    return route.fulfill({ json: basicUsGuide(input) });
  });
}
function mockPhoto(page: Page, inputs: UsPhotoInput[], result?: UsPhotoResult) {
  return page.route("**/api/us/repair-photo", (route) => {
    inputs.push(route.request().postDataJSON());
    if (!result) return route.abort("connectionreset");
    return route.fulfill({ json: result });
  });
}

test("picking, replacing, removing and restoring a photo never transmits it without separate consent", async ({
  page,
}) => {
  const photos: UsPhotoInput[] = [],
    guides: UsGuideInput[] = [];
  await mockPhoto(page, photos);
  await mockGuide(page, guides);
  await start(page);
  const pick = page.getByLabel("Choose photo", { exact: true });
  await pick.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("alert")).toContainText(/JPG/);
  await expect(submit(page)).toBeEnabled();
  await attach(page);
  await expect(consent(page)).not.toBeChecked();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).include(".us-review").analyze()).violations,
  ).toEqual([]);
  await consent(page).check();
  await expect(
    page.getByLabel("Replace photo", { exact: true }),
  ).toBeAttached();
  await attach(page);
  await expect(consent(page)).not.toBeChecked();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(preview(page)).toHaveCount(0);
  await expect(consent(page)).toHaveCount(0);
  await attach(page);
  await consent(page).check();
  expect(
    await page.evaluate(() =>
      JSON.stringify([history.state, sessionStorage, localStorage]),
    ),
  ).not.toMatch(/data:image|private-address-photo|photoConsent/i);
  await page.reload();
  await expect(preview(page)).toHaveCount(0);
  await attach(page);
  await expect(consent(page)).not.toBeChecked();
  await page
    .getByRole("checkbox", { name: /Use AI for a tailored guide/ })
    .check();
  await submit(page).click();
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Photo observations" }),
  ).toHaveCount(0);
  expect(photos).toHaveLength(0);
  expect(guides).toHaveLength(1);
  expect(guides[0].aiConsent).toBe(true);
  expect(JSON.stringify(guides)).not.toMatch(/photo|data:image/i);
});

test("an observed photo stays independent of legal AI and is excluded from legal and city price retries", async ({
  page,
}) => {
  const photos: UsPhotoInput[] = [],
    guides: UsGuideInput[] = [];
  const prices: unknown[] = [];
  await mockPhoto(page, photos, {
    status: "observed",
    observations: [
      { status: "observed", signs: ["discoloration"], locations: ["ceiling"] },
    ],
  });
  await mockGuide(page, guides, true);
  await page.route("**/api/us/prices", (route) => {
    prices.push(route.request().postDataJSON());
    return route.fulfill({ json: { status: "unavailable", items: [] } });
  });
  await start(page);
  await attach(page);
  await consent(page).check();
  await expect(
    page.getByRole("checkbox", { name: /Use AI for a tailored guide/ }),
  ).not.toBeChecked();
  await submit(page).click();
  const findings = page.getByRole("region", { name: "Photo observations" });
  await expect(findings).toContainText(
    /discoloration or staining on the ceiling/,
  );
  await expect(findings).toContainText("Limits of this photo");
  await expect(findings).toContainText("Note where the mark ends");
  await expect(
    page.getByRole("textbox", { name: "Edit repair request" }),
  ).toHaveValue(/The photo shows discoloration or staining on the ceiling/);
  expect(
    (await new AxeBuilder({ page }).include(".us-photo-result").analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Retry source lookup" }).click();
  await expect(findings).toBeVisible();
  await page
    .getByRole("button", { name: "Check current prices by city" })
    .click();
  const compare = page.getByRole("button", {
    name: "Compare published prices",
  });
  for (let i = 0; i < 2; i++) {
    const done = page.waitForResponse("**/api/us/prices");
    await compare.click();
    await done;
  }
  expect(photos).toHaveLength(1);
  expect(photos[0]).toEqual({
    country: "US",
    issue: "electrical",
    danger: false,
    consent: true,
    images: [expect.stringMatching(/^data:image\/jpeg;base64,/)],
  });
  expect(photos[0].images[0].length).toBeLessThanOrEqual(400000);
  expect(guides.map((i) => i.aiConsent)).toEqual([false, false]);
  expect(prices).toHaveLength(2);
  expect(JSON.stringify([...prices, ...guides])).not.toMatch(
    /photo|data:image|private-address/i,
  );
});

test("photo network failure and an unclear response leave the Korean text guide available", async ({
  page,
}) => {
  const photos: UsPhotoInput[] = [],
    guides: UsGuideInput[] = [];
  await mockPhoto(page, photos);
  await mockGuide(page, guides);
  await start(page, true);
  await attach(page);
  await consent(page).check();
  await submit(page).click();
  const findings = page.getByRole("region", { name: "사진에서 보이는 특징" });
  await expect(findings).toContainText("사진 관찰을 이용할 수 없어");
  await expect(
    page.getByRole("heading", { name: "다음에 할 일", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "선택 내용 수정" }).click();
  await expect(preview(page)).toHaveCount(0);
  await page.unroute("**/api/us/repair-photo");
  await mockPhoto(page, photos, {
    status: "unclear",
    observations: [{ status: "unclear", signs: [], locations: [] }],
  });
  await attach(page);
  await consent(page).check();
  await submit(page).click();
  await expect(findings).toContainText("문제 부위의 상태를 구분하기 어려워요");
  await expect(findings).toContainText("밝은 전체 사진");
  await expect(
    page.getByRole("textbox", { name: "영문 수리 요청문 수정" }),
  ).not.toHaveValue(/The photo shows|unclear/i);
  expect(photos).toHaveLength(2);
  expect(guides).toHaveLength(2);
});

test("reported danger sends no image, and visible wiring shows safety guidance before legal or price requests", async ({
  page,
}) => {
  const photos: UsPhotoInput[] = [],
    guides: UsGuideInput[] = [];
  let priceCount = 0;
  await mockPhoto(page, photos, {
    status: "safety",
    observations: [
      { status: "unclear", signs: ["exposed_wiring"], locations: [] },
    ],
  });
  await mockGuide(page, guides);
  await page.route("**/api/us/prices", (route) => {
    priceCount++;
    return route.abort();
  });
  await start(page);
  await attach(page);
  await consent(page).check();
  const danger = page.getByLabel(/There’s an immediate danger/);
  await danger.check();
  await expect(submit(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Call 911" })).toBeVisible();
  expect(photos).toHaveLength(0);
  await danger.uncheck();
  await attach(page);
  await consent(page).check();
  await submit(page).click();
  await expect(
    page.getByRole("heading", { name: "Get to safety now" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Call 911" })).toHaveAttribute(
    "href",
    "tel:911",
  );
  await expect(
    page.getByRole("region", { name: "Photo observations" }),
  ).toContainText(/damaged wiring/);
  await expect(
    page.getByRole("heading", {
      name: /price references|Your next steps|costs/i,
    }),
  ).toHaveCount(0);
  expect(photos).toHaveLength(1);
  expect(guides).toHaveLength(0);
  expect(priceCount).toBe(0);
});

test("cancelled photo requests and browser forward cannot restore a stale observation", async ({
  page,
}) => {
  const guides: UsGuideInput[] = [];
  await mockGuide(page, guides);
  let release!: () => void;
  const holdFirst = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/api/us/repair-photo", async (route) => {
    requests++;
    if (requests === 1) {
      await holdFirst;
      await route
        .fulfill({
          json: {
            status: "safety",
            observations: [
              {
                status: "observed",
                signs: ["fire_smoke"],
                locations: ["ceiling"],
              },
            ],
          },
        })
        .catch(() => {});
    } else {
      await route.fulfill({
        json: {
          status: "observed",
          observations: [
            {
              status: "observed",
              signs: ["standing_water"],
              locations: ["floor_surface"],
            },
          ],
        },
      });
    }
  });
  await start(page);
  await attach(page);
  await consent(page).check();
  const inFlight = page.waitForRequest("**/api/us/repair-photo");
  await submit(page).click();
  await inFlight;
  try {
    await page.getByRole("button", { name: "Cancel analysis" }).click();
    await expect(submit(page)).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await attach(page);
    await expect(consent(page)).not.toBeChecked();
    await consent(page).check();
    await submit(page).click();
    await expect(
      page.getByRole("region", { name: "Photo observations" }),
    ).toContainText(/Keep away from wet electrical equipment/);
  } finally {
    release();
  }
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  expect(guides).toHaveLength(1);
  await page.goBack();
  await attach(page);
  await page.goForward();
  await expect(submit(page)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Photo observations" }),
  ).toHaveCount(0);
  expect(requests).toBe(2);
});
