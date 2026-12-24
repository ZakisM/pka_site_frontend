import { expect, searchBox, test } from "./fixtures";
import type { Page } from "@playwright/test";

const panel = (page: Page) => page.getByRole("region", { name: "Search" });
const at = async (page: Page) => panel(page).evaluate((element) => Math.round(element.scrollTop));
const scrollTo = async (page: Page, top: number) => {
  await panel(page).evaluate((element, to) => {
    element.scrollTop = to;
  }, top);
  await expect.poll(async () => at(page)).toBe(top);
  await page.waitForTimeout(80);
};

/** The first result in view, and how far down the panel. */
const first = async (page: Page) =>
  panel(page).evaluate((element) => {
    const { top } = element.getBoundingClientRect();
    const item = [...element.querySelectorAll<HTMLElement>("[data-at]")].find(
      (each) => each.getBoundingClientRect().top >= top,
    );

    return { at: item?.dataset.at, offset: Math.round((item?.getBoundingClientRect().top ?? 0) - top) };
  });
const close = async (page: Page) => {
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/q=/u);
};
const reopen = async (page: Page) => {
  await searchBox(page).click();
  await expect(page).toHaveURL(/q=kyle/u);
  await expect(panel(page)).toBeVisible();
  // Wait for the router's scroll restoration and the panel's animation.
  await page.waitForTimeout(700);
};
const type = async (page: Page, words: string) => {
  await searchBox(page).fill(words);
  await expect(page).toHaveURL(new RegExp(`q=${words}`, "u"));
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await page.waitForTimeout(700);
};

test.beforeEach(async ({ page }) => {
  await page.goto("/watch/5");
  await type(page, "kyle");
});

test("closed and opened again, a search is where it was left", async ({ page }) => {
  await scrollTo(page, 900);

  const left = await first(page);

  await close(page);
  await page.waitForTimeout(900);
  await reopen(page);
  expect(await first(page)).toEqual(left);

  // Closed at once, before the results have finished arriving.
  await close(page);
  await reopen(page);
  expect(await first(page)).toEqual(left);
});

test("left at its top, a search opens at its top, wherever it was before", async ({ page }) => {
  await scrollTo(page, 900);
  await close(page);
  await reopen(page);
  await scrollTo(page, 0);
  await close(page);
  await reopen(page);
  expect(await at(page)).toBe(0);
});

test("left beside the video, a search opens at the same result across the page", async ({ page }) => {
  await page.locator("[data-hit]").nth(2).click();
  await page.waitForTimeout(700);
  await scrollTo(page, 1200);

  const left = await first(page);

  await close(page);
  await reopen(page);
  expect(await first(page)).toEqual(left);
});

test("other words, and the same words typed again, start at the top", async ({ page }) => {
  await scrollTo(page, 900);
  await type(page, "taylor");
  expect(await at(page)).toBe(0);
  await type(page, "kyle");
  expect(await at(page)).toBe(0);

  await scrollTo(page, 900);
  await close(page);
  await type(page, "taylor");
  expect(await at(page)).toBe(0);
});

test("cleared, or gone home from, a search starts at the top", async ({ page }) => {
  await scrollTo(page, 900);
  await close(page);
  await page.getByRole("button", { name: "Clear search" }).click();
  await type(page, "kyle");
  expect(await at(page)).toBe(0);

  await scrollTo(page, 900);
  await page.getByRole("link", { name: "PKA Index home" }).click();
  await expect(searchBox(page)).toHaveValue("");
  await type(page, "kyle");
  expect(await at(page)).toBe(0);
});

test("another order starts at the top, and is kept to when opened again", async ({ page }) => {
  await scrollTo(page, 900);
  await page.getByRole("button", { name: "Most matches" }).click();
  await expect.poll(async () => at(page)).toBe(0);
  await page.waitForTimeout(400);
  expect(await at(page)).toBe(0);
  await scrollTo(page, 600);

  const left = await first(page);

  await close(page);
  await reopen(page);
  expect(await first(page)).toEqual(left);
  await page.getByRole("button", { name: "Newest" }).click();
  await page.waitForTimeout(400);
  expect(await at(page)).toBe(0);
});

test("back and forward keep each search where it was", async ({ page }) => {
  await scrollTo(page, 900);

  const left = await first(page);

  await page.goBack();
  await expect(page).toHaveURL("/watch/5");
  await page.waitForTimeout(800);
  await page.goForward();
  await expect(page).toHaveURL(/q=kyle/u);
  await page.waitForTimeout(700);
  expect(await first(page)).toEqual(left);
});

test("opened over another episode, a search is where it was left", async ({ page }) => {
  await scrollTo(page, 900);

  const left = await first(page);

  await close(page);
  await page.getByRole("button", { name: "All episodes" }).click();
  await page.getByRole("region", { name: "All episodes" }).locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await reopen(page);
  expect(await first(page)).toEqual(left);
});

test("a click opens the search again, and Enter does nothing", async ({ page }) => {
  await scrollTo(page, 900);

  // The results are already open, first at full width and then beside the
  // video: clicking the box changes nothing.
  await searchBox(page).click();
  await searchBox(page).press("Enter");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL("/watch/5?q=kyle");
  expect(await at(page)).toBe(900);
  await page.locator("[data-hit]").nth(9).click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");
  await searchBox(page).click();
  await page.waitForTimeout(300);
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");

  await close(page);
  await searchBox(page).focus();
  await searchBox(page).press("Enter");
  await page.waitForTimeout(300);
  await expect(page).not.toHaveURL(/q=/u);
  await searchBox(page).click();
  await expect(page).toHaveURL(/q=kyle/u);

  // With the box empty, there is nothing to reopen until something is typed.
  await close(page);
  await page.getByRole("button", { name: "Clear search" }).click();
  await searchBox(page).click();
  await page.waitForTimeout(300);
  await expect(page).not.toHaveURL(/q=/u);
  await searchBox(page).fill("taylor");
  await expect(page).toHaveURL(/q=taylor/u);
  await close(page);
  await searchBox(page).fill("");
  await searchBox(page).fill("taylor");
  await expect(page).toHaveURL(/q=taylor/u);
});

// The video scrolls away with the page there, and its position above the screen
// was used as the top of the results.
test("a very short screen goes back to where the results were left too", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 320 });

  const top = async () => page.evaluate(() => Math.round(globalThis.scrollY));

  await page.evaluate(() => globalThis.scrollTo(0, 2400));
  await expect.poll(top).toBeGreaterThan(2000);
  await page.waitForTimeout(300);

  const left = await top();

  await close(page);
  await page.getByRole("textbox").first().click();
  await expect(page).toHaveURL(/q=kyle/u);
  await page.waitForTimeout(300);
  expect(Math.abs((await top()) - left)).toBeLessThan(20);
});
