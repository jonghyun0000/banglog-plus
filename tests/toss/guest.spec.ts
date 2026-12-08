import { expect, test, type Page } from "@playwright/test";
import { makeAnalysis } from "../../shared/analysis";
import { consentVersion } from "../../shared/schema";
import { openRepairLog, openServiceMenu } from "../helpers/service-menu";

const api = "https://banglog-plus.vercel.app/api";
const local = "http://127.0.0.1:5186";
const version = {
  ready: true,
  ai: "live",
  storage: "database",
  retentionHours: 24,
  consentVersion,
};
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const issueCard = (p: Page, title: string) =>
  p.getByRole("button").filter({ has: p.getByText(title, { exact: true }) });
const terms = (p: Page) => p.getByRole("checkbox", { name: /위 처리 안내/ });
const analyze = (p: Page) => button(p, "수리 가이드 확인하기");

test.beforeEach(async ({ context, page }) => {
  await context.route("**/*", (r) =>
    new URL(r.request().url()).origin === local ? r.continue() : r.abort(),
  );
  await page.route(api + "/config", (r) => r.fulfill({ json: version }));
});

async function mockGuest(page: Page) {
  const calls: string[] = [];
  await page.route(api + "/sessions", (r) => {
    expect(r.request().postDataJSON()).toEqual({
      noticeAccepted: true,
      consentVersion,
    });
    calls.push("session");
    return r.fulfill({ status: 201, json: { token: "toss-browser-test" } });
  });
  await page.route(api + "/analyses", (r) => {
    expect(r.request().headers().authorization).toBe(
      "Bearer toss-browser-test",
    );
    const payload = r.request().postDataJSON();
    const result = makeAnalysis(
      payload.intake,
      "00000000-0000-4000-8000-000000000001",
      "live",
      "mocked-test-response",
    );
    if (payload.photos) {
      expect(payload.photos.consent).toBe(true);
      expect(payload.photos.images).toHaveLength(1);
      expect(payload.photos.images[0]).toMatch(/^data:image\/jpeg;base64,/);
      result.photoAnalysis = {
        source: "openai",
        status: "analyzed",
        signs: [],
        count: 1,
        observations: [
          {
            status: "observed",
            signs: [],
            visualSummary: "사진에 기기 표시창이 보여요.",
            detectedErrorCode: "E03",
            detectedManufactureYear: null,
          },
        ],
      };
    }
    calls.push(payload.photos ? "photo-analysis" : "analysis");
    return r.fulfill({ json: result });
  });
  await page.route(api + "/analyses/*/events", (r) => {
    expect(r.request().postDataJSON()).toEqual({ event: "copy_success" });
    expect(r.request().headers().authorization).toBe(
      "Bearer toss-browser-test",
    );
    calls.push("copy-event");
    return r.fulfill({ status: 204 });
  });
  await page.route(api + "/session", (r) => {
    expect(r.request().method()).toBe("DELETE");
    expect(r.request().headers().authorization).toBe(
      "Bearer toss-browser-test",
    );
    calls.push("delete-session");
    return r.fulfill({ status: 204 });
  });
  return calls;
}

async function start(page: Page, issue: string) {
  await page.goto("/");
  await button(page, "우리 집 수리 문제 확인하기").click();
  await issueCard(page, issue).click();
}

async function boilerReview(page: Page) {
  await start(page, "보일러가 고장 났어요");
  for (
    let i = 0;
    i < 10 && !(await button(page, "입력한 내용 확인하기").isVisible());
    i++
  ) {
    await button(page, "다음").click();
  }
  await button(page, "입력한 내용 확인하기").click();
}

test("웹 홈과 같은 제목·혜택·CTA에서 일곱 문제 중 하나를 고른다", async ({
  page,
}) => {
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".home h1")).toContainText("누가 부담하나요?");
    await expect(
      page
        .getByRole("region", { name: "방로그에서 확인할 내용" })
        .locator("strong"),
    ).toHaveCount(3);
    await button(page, "우리 집 수리 문제 확인하기").click();
    await expect(
      page.getByRole("heading", { name: "어떤 문제가 생겼나요?" }),
    ).toBeVisible();
    for (const name of [
      "곰팡이가 생겼어요",
      "물이 새요",
      "벽지·장판이 손상됐어요",
      "배수가 안 돼요",
      "전구가 고장났어요",
      "집에 설치된 옵션에 문제가 있어요",
      "보일러가 고장 났어요",
    ])
      await expect(issueCard(page, name)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("세면대 한 곳의 분기·가격·문구 편집과 복사를 유지한다", async ({
  page,
  context,
}) => {
  const calls = await mockGuest(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: local,
  });
  await start(page, "배수가 안 돼요");
  for (const choice of [
    "물이 천천히 내려가요",
    "지금 위험 신호는 없어요",
    "세면대",
    "이곳 한 군데만 그래요",
    "넘치거나 주변으로 새지는 않아요",
    "배수구 약품은 넣지 않았어요",
    "아직 해본 조치는 없어요",
  ])
    await button(page, choice).click();
  await page
    .getByRole("radio", { name: "입주 후 처음 생겼어요", exact: true })
    .check();
  await button(page, "다음").click();
  await button(page, "아직 연락하지 않았어요").click();
  await button(page, "입력한 내용 확인하기").click();
  await expect(terms(page)).not.toBeChecked();
  expect(calls).toEqual([]);
  await terms(page).check();
  await analyze(page).click();
  await expect(page.locator(".result-overview")).toContainText(
    "눈에 보이는 이물질부터 확인해요",
  );
  const cases = page.getByRole("region", { name: "비슷한 수리 비용 사례" });
  await expect(cases).toContainText("세면대 트랩 청소와 배수 마개 교체");
  await expect(cases).not.toContainText("싱크대 배관 막힘 제거");
  const caseSource = cases.getByRole("link", {
    name: /세면대 트랩 청소와 배수 마개 교체 숨고 원문 보기/,
  });
  const caseUrl =
    "https://soomgo.com/portfolio/detail/6a36732dfa098b0effd45751?from=portfolio_detail";
  await expect(caseSource).toHaveAttribute("href", caseUrl);
  await context.route(caseUrl, (route) =>
    route.fulfill({ contentType: "text/html", body: "공개 사례" }),
  );
  const opened = page.waitForEvent("popup");
  await caseSource.click();
  const casePage = await opened;
  await expect(casePage).toHaveURL(caseUrl);
  await casePage.close();
  await button(page, "집주인에게 보낼 문구 보기").click();
  await page
    .getByRole("textbox", { name: "집주인에게 보낼 문구" })
    .fill("세면대 점검 일정을 알려주세요.");
  await page
    .getByRole("button", { name: /문구 복사/ })
    .first()
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "세면대 점검 일정을 알려주세요.",
  );
  await expect.poll(() => calls).toEqual(["session", "analysis", "copy-event"]);
  await button(page, "현재 세션 기록 삭제").click();
  expect(calls).not.toContain("delete-session");
  await button(page, "기록 삭제 확인").click();
  await expect
    .poll(() => calls)
    .toEqual(["session", "analysis", "copy-event", "delete-session"]);
  await expect(button(page, "현재 세션 기록 삭제")).toHaveCount(0);
});

test("원래 전구 빠른 경로와 위험할 때 119 안내·차단을 유지한다", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "전구가 고장났어요").click();
  await button(page, "전구 한 개가 켜지지 않아요").click();
  await page.getByLabel("위험 신호 직접 입력").fill("콘센트에서 불꽃이 튀어요");
  await expect(
    page.getByRole("link", { name: "119에 전화하기" }),
  ).toHaveAttribute("href", "tel:119");
  await expect(
    button(page, "위험 신호가 있어 진행을 중단했어요"),
  ).toBeDisabled();
  await button(page, "지금 위험 신호는 없어요").click();
  await button(page, "전구·형광등만 바꿀 수 있어요").click();
  await expect(page.getByText("지금 확인할 것", { exact: true })).toBeVisible();
  await button(page, "집에 원래 있던 시설이에요").click();
  await button(page, "아직 연락하지 않았어요").click();
  await expect(page.getByText("발견 시점·입주 당시 상태 (선택)")).toBeVisible();
});

test("사진 동의·서버 분석·기기 저장을 구분하고 저장된 안내를 다시 연다", async ({
  page,
}) => {
  const calls = await mockGuest(page);
  await boilerReview(page);
  const png = await page.evaluate(
    () => document.createElement("canvas").toDataURL("image/png").split(",")[1],
  );
  await page.getByLabel("문제 사진 선택", { exact: true }).setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByAltText("첨부한 문제 사진 1")).toBeVisible();
  await terms(page).check();
  await expect(analyze(page)).toBeDisabled();
  expect(calls).toEqual([]);
  await page.getByRole("checkbox", { name: /사진 1장을.*(전송|보내)/ }).check();
  await analyze(page).click();
  await expect(page.locator(".photo-result")).toContainText(
    /E03|사진에 기기 표시창이 보여요/,
  );
  await button(page, "이 상황을 수선 기록으로 이어가기").click();
  await expect(
    page.getByRole("checkbox", { name: /분석에 쓴 사진 1장도/ }),
  ).not.toBeChecked();
  await button(page, "기록 초안에 가져오기").click();
  await expect(page.getByRole("link", { name: /파일 내려받기/ })).toHaveCount(
    0,
  );
  await page.getByLabel("발견 사진·영상 첨부").setInputFiles({
    name: "현장-기록.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page.getByLabel("문제 위치 (같은 위치끼리 비교)").fill("보일러실");
  await expect(button(page, "이 기기에 기록 저장")).toBeDisabled();
  await page.getByRole("checkbox", { name: /이 기기에 보관/ }).check();
  await button(page, "이 기기에 기록 저장").click();
  await expect(page.getByText(/이 기기에 저장했어요/)).toBeVisible();
  await page.goto("about:blank");
  await page.goto("/");
  await openRepairLog(page);
  await page.getByLabel("저장된 수선 기록").selectOption({ index: 1 });
  await expect(page.getByLabel("문제 위치 (같은 위치끼리 비교)")).toHaveValue(
    "보일러실",
  );
  await expect(
    page.getByRole("link", { name: "파일 내려받기: 현장-기록.png" }),
  ).toHaveAttribute("href", /^blob:/);
  await expect(
    page.getByRole("link", { name: /분석에 사용한 사진/ }),
  ).toHaveCount(0);
  await page.getByText(/안내 1 ·/).click();
  await button(page, "전체 안내와 근거 다시 보기").click();
  await expect(page.locator(".result-overview")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "사진에서 확인한 내용" }),
  ).toContainText(/E03|사진에 기기 표시창이 보여요/);
  expect(calls).toEqual(["session", "photo-analysis"]);
});

test("서버 고지 버전이 다르면 동의 없이 분석을 전송하지 않는다", async ({
  page,
}) => {
  await page.route(api + "/config", (r) =>
    r.fulfill({ json: { ...version, consentVersion: "previous-test-notice" } }),
  );
  const calls = await mockGuest(page);
  await boilerReview(page);
  await expect(button(page, "기기에서 기본 안내 보기")).toBeVisible();
  await expect(analyze(page)).toHaveCount(0);
  await expect(terms(page)).toHaveCount(0);
  await expect(page.getByLabel("문제 사진 선택", { exact: true })).toHaveCount(
    0,
  );
  expect(calls).toEqual([]);
});

test("서버 장애 중에도 기기 기본 안내에 도달한다", async ({ page }) => {
  await page.route(api + "/config", (r) =>
    r.fulfill({ status: 503, json: { error: "test" } }),
  );
  const calls = await mockGuest(page);
  await boilerReview(page);
  await button(page, "기기에서 기본 안내 보기").click();
  await expect(page.locator(".result-overview")).toContainText("집주인");
  expect(calls).toEqual([]);
});

test("개인정보 안내와 공식 판례 원문을 열고 비회원 메뉴만 제공한다", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const menu = await openServiceMenu(page);
  await expect(menu.getByText(/로그인|관리자/)).toHaveCount(0);
  await button(page, "개인정보 안내").click();
  await expect(
    page.getByRole("heading", { name: "수선 기록장은 이 기기에만 보관해요" }),
  ).toBeVisible();
  await openServiceMenu(page);
  await button(page, "수리 전 참고 판례 보기").click();
  const source = page
    .getByRole("link", { name: "국가법령정보센터 판결 원문 ↗" })
    .first();
  await expect(source).toHaveAttribute(
    "href",
    /^https:\/\/(?:www\.)?law\.go\.kr\//,
  );
  const sourceUrl = (await source.getAttribute("href"))!;
  await context.route(sourceUrl, (route) =>
    route.fulfill({
      contentType: "text/plain; charset=utf-8",
      body: "테스트용 공식 문서",
    }),
  );
  const opened = page.waitForEvent("popup");
  await source.click();
  const popup = await opened;
  await expect(popup).toHaveURL(sourceUrl);
  await expect(popup.locator("body")).toContainText("테스트용 공식 문서");
});
