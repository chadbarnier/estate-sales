import type { Page, TestInfo } from "@playwright/test";

export const isMobile = (testInfo: TestInfo) => testInfo.project.name !== "desktop";

/** The visible main navigation: bottom tab bar on phones, header links on desktop. */
export function mainNav(page: Page, testInfo: TestInfo) {
  return isMobile(testInfo)
    ? page.locator("nav[aria-label='Main']").last()
    : page.locator("header nav[aria-label='Main']");
}
