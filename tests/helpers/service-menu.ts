import type { Page } from "@playwright/test";

export async function openServiceMenu(
  page: Page,
  language: "ko" | "en" = "ko",
) {
  const en = language === "en";
  await page
    .getByRole("button", { name: en ? "Menu" : "메뉴", exact: true })
    .click();
  return page.getByRole("navigation", {
    name: en ? "Service menu" : "서비스 메뉴",
    exact: true,
  });
}

export async function openRepairLog(page: Page) {
  const menu = await openServiceMenu(page);
  await menu
    .getByRole("button", { name: "수선 요청·퇴실 기록장", exact: true })
    .click();
}
