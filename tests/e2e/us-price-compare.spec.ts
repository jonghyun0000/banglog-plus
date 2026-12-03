import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 } });
test("current price lookup follows the selected city and work and recovers after unavailable prices", async ({
  page,
}) => {
  const requests: unknown[] = [];
  await page.route("**/api/us/prices", async (route) => {
    const data = route.request().postDataJSON();
    requests.push(data);
    if (requests.length === 1) return route.abort();
    if (data.city !== "San Jose")
      return route.fulfill({ json: { status: "no-coverage", items: [] } });
    return route.fulfill({
      json: {
        status: "found",
        items: [
          {
            provider: "Source fixture",
            title: "One drain service",
            url: "https://example.com/one-drain",
            priceUsd: 125,
            kind: "service",
            locality: "city",
            area: "San Jose, CA",
            description: "Accessible sink drain",
            basis: "flat",
            unit: "job",
            quantity: 1,
            checkedAt: "2026-12-03T00:00:00.000Z",
          },
        ],
      },
    });
  });
  await page.goto("/?lang=en&country=US&state=CA");
  await page.getByRole("button", { name: "Check a repair problem" }).click();
  await page.getByRole("button", { name: /Drain or plumbing/ }).click();
  await page.getByRole("button", { name: /Only one sink/ }).click();
  await page.getByRole("button", { name: "I haven’t reported it" }).click();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await page
    .getByRole("button", { name: "Check current prices by city" })
    .click();
  const field = page.getByLabel("City (no street address)");
  const compare = page.getByRole("button", {
    name: "Compare published prices",
  });
  const message = page.getByRole("textbox", { name: "Edit repair request" });
  await message.fill("Please visit tomorrow.");
  await compare.click();
  await expect(page.getByText(/couldn’t read a current price/)).toBeVisible();
  await compare.click();
  await expect(
    page.getByRole("link", { name: "Source fixture" }),
  ).toHaveAttribute("href", "https://example.com/one-drain");
  await expect(page.getByText("$125", { exact: true })).toBeVisible();
  await field.fill("Fresno");
  await expect(page.getByText("$125", { exact: true })).toHaveCount(0);
  await compare.click();
  await expect(
    page.getByText(/don’t have a matching published price/),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Find more local prices on Google" }),
  ).toHaveAttribute("href", /Fresno/);
  expect(requests.at(-1)).toEqual({
    country: "US",
    state: "CA",
    city: "Fresno",
    scope: "single-sink",
    language: "en",
  });
  await expect(message).toHaveValue("Please visit tomorrow.");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("New York mold issue searches only inspection prices and creates an editable follow-up", async ({
  page,
}) => {
  await page.route("**/api/us/prices", (route) =>
    route.fulfill({ json: { status: "no-coverage", items: [] } }),
  );
  await page.goto("/?lang=en&country=US&state=NY");
  await page.getByRole("button", { name: "Check a repair problem" }).click();
  await page.getByRole("button", { name: /Mold or dampness/ }).click();
  await page.getByRole("button", { name: "I’ve reported it" }).click();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await expect(
    page.getByRole("textbox", { name: "Edit repair request" }),
  ).toHaveValue(/following up[\s\S]*possible mold/);
  const field = page.getByLabel("City (no street address)");
  await field.fill("123 Main St");
  const submit = page.getByRole("button", { name: "Compare published prices" });
  await expect(submit).toBeDisabled();
  await field.fill("New York");
  const request = page.waitForRequest("**/api/us/prices");
  await submit.click();
  expect((await request).postDataJSON()).toMatchObject({
    scope: "mold-inspection",
    state: "NY",
    city: "New York",
  });
  await expect(
    page.getByText(/don’t have a matching published price/),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "One Time Plumbing" }),
  ).toHaveCount(0);
});

test("online bulb packs can be compared without a city and show the price per bulb", async ({
  page,
}) => {
  await page.route("**/api/us/prices", (route) =>
    route.fulfill({
      json: {
        status: "found",
        items: [
          {
            provider: "Retail fixture",
            title: "E26 LED two pack",
            url: "https://example.com/light",
            priceUsd: 4.99,
            kind: "product",
            locality: "us-online",
            area: "U.S. online catalog",
            description: "Two E26 LED bulbs.",
            basis: "retail",
            unit: "pack",
            quantity: 2,
            checkedAt: "2026-12-03T00:00:00.000Z",
          },
        ],
      },
    }),
  );
  await page.goto("/?lang=en&country=US&state=CA");
  await page.getByRole("button", { name: "A light isn’t working" }).click();
  await page
    .getByRole("button", { name: "One replaceable bulb is out" })
    .click();
  await page.getByRole("button", { name: "I haven’t reported it" }).click();
  await page.getByRole("button", { name: "Get my guide" }).click();
  await page
    .getByRole("button", { name: "Check current prices by city" })
    .click();
  await page.getByLabel(/City \(optional/).fill("");
  const request = page.waitForRequest("**/api/us/prices");
  await page.getByRole("button", { name: "Compare published prices" }).click();
  expect((await request).postDataJSON()).not.toHaveProperty("city");
  await expect(page.locator(".us-compare")).toContainText("$2.50 per bulb");
  await expect(page.locator(".us-compare [role='status']")).toContainText(
    "U.S. online",
  );
});
