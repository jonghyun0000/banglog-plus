import { expect, test } from "@playwright/test";
import { makeAnalysis } from "../../shared/analysis";
import type { Intake } from "../../shared/schema";
import { basicUsGuide, type UsGuideInput } from "../../shared/us-guide";

test.use({ viewport: { width: 390, height: 844 } });

test("a failed initial connection can still be retried after choosing a problem", async ({
  page,
}) => {
  let online = false;
  await page.route("**/api/config", (route) =>
    online ? route.continue() : route.abort("connectionrefused"),
  );
  await page.goto("/");
  const retry = page.getByRole("button", { name: "연결 다시 시도" });
  await expect(retry).toBeVisible();
  await page
    .getByRole("button", { name: "우리 집 수리 문제 확인하기", exact: true })
    .click();
  await page.getByRole("button", { name: /보일러가 고장 났어요/ }).click();
  await expect(retry).toBeVisible();
  online = true;
  const config = page.waitForResponse(
    (r) => r.url().endsWith("/api/config") && r.ok(),
  );
  await retry.click();
  await config;
  await expect(retry).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "지금 보이는 증상은 무엇인가요?" }),
  ).toBeVisible();
});

test("Korean retry replays the unanswered request and respects the current consent", async ({
  page,
}) => {
  await page.route("**/api/sessions", (route) =>
    route.fulfill({ status: 201, json: { token: "network-test-session" } }),
  );
  const submissions: { intake: Intake; idempotencyKey: string }[] = [];
  await page.route("**/api/analyses", async (route) => {
    const body = route.request().postDataJSON();
    submissions.push(body);
    if (submissions.length === 1) {
      // A connection can fail after the server has accepted the original request.
      return route.abort("connectionreset");
    }
    return route.fulfill({
      json: makeAnalysis(
        body.intake,
        "10000000-0000-4000-8000-000000000001",
        "mock",
        "test",
      ),
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "우리 집 수리 문제 확인하기", exact: true })
    .click();
  await page.getByRole("button", { name: /보일러가 고장 났어요/ }).click();
  for (let i = 0; i < 12; i++) {
    if (
      await page
        .getByRole("button", { name: "입력한 내용 확인하기" })
        .isVisible()
    )
      break;
    await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  await page.getByRole("button", { name: "입력한 내용 확인하기" }).click();
  const consent = page.getByRole("checkbox", {
    name: /위 처리 안내를 확인했어요/,
  });
  await consent.check();
  await page
    .getByRole("button", { name: "수리 가이드 확인하기", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "입력한 내용은 이 화면에 남아 있어요",
  );
  await expect(consent).toBeChecked();
  const retry = page.getByRole("button", { name: "연결 후 다시 시도" });
  await consent.uncheck();
  await expect(retry).toBeDisabled();
  expect(submissions).toHaveLength(1);
  await consent.check();
  await retry.click();
  await expect(
    page.getByRole("heading", { name: /보일러 고장 수리 가이드/ }),
  ).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(submissions[0]);
});

test("US retry only looks up sources again, even if AI was enabled for the unanswered request", async ({
  page,
}) => {
  const inputs: UsGuideInput[] = [];
  await page.route("**/api/us/repair-guide", async (route) => {
    const input = route.request().postDataJSON() as UsGuideInput;
    inputs.push(input);
    if (inputs.length === 1) return route.abort("connectionreset");
    return route.fulfill({ json: basicUsGuide(input) });
  });
  await page.goto("/?lang=en");
  await page.getByLabel("State where you rent").selectOption("NY");
  await page.getByRole("button", { name: "Check a repair problem" }).click();
  await page.getByRole("button", { name: /^No heat or hot water/ }).click();
  await page.getByRole("button", { name: "I’ve reported it" }).click();
  await page.getByLabel(/OpenAI/).check();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(page.getByText(/We couldn’t fetch the sources/)).toBeVisible();
  await expect(page.getByText(/No source-backed guidance/)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Your next steps" }),
  ).toBeVisible();
  expect(inputs).toHaveLength(1);
  await page.getByRole("button", { name: "Retry source lookup" }).click();
  await expect(page.getByText(/No source-backed guidance/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry source lookup" }),
  ).toHaveCount(0);
  expect(inputs).toHaveLength(2);
  expect(inputs[0]).toMatchObject({
    aiConsent: true,
    state: "NY",
    issue: "heat",
    contact: "reported",
  });
  expect(inputs[1]).toEqual({ ...inputs[0], aiConsent: false });
});
