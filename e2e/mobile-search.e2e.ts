import { expect, searchBox, test } from "./fixtures";

test("a search opens where it was left, and other words at the top", async ({ page }) => {
  await page.goto("/watch/5");
  await searchBox(page).fill("kyle");

  const hit = page.locator("[data-hit]").nth(12);

  await expect(hit).toBeAttached();
  await page.waitForTimeout(300);
  await hit.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(200);

  const place = async () => hit.evaluate((element) => element.getBoundingClientRect().top);
  const left = await place();

  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(page).toHaveURL("/watch/5");
  await searchBox(page).tap();
  await expect(page).toHaveURL("/watch/5?q=kyle");
  await page.waitForTimeout(500);

  const now = await place();

  expect(Math.abs(now - left)).toBeLessThan(2);
  await searchBox(page).fill("taylor");
  await expect(page).toHaveURL("/watch/5?q=taylor");
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("Enter puts the keyboard away, and plays nothing", async ({ page }) => {
  await page.goto("/watch/5");
  await searchBox(page).tap();
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await searchBox(page).press("Enter");
  await expect(searchBox(page)).not.toBeFocused();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL("/watch/5?q=kyle");
});

test("search is an icon beside the others until it is used", async ({ page }) => {
  await page.goto("/watch/5");

  const box = searchBox(page);
  const width = async () => (await box.locator("..").boundingBox())?.width ?? 0;
  const random = page.getByRole("link", { name: "Random episode" });

  expect(await width()).toBe(44);
  await expect(random).toBeInViewport({ ratio: 1 });

  // Opened and left alone, it closes again.
  await box.tap();
  await expect(box).toBeFocused();
  expect(await width()).toBeGreaterThan(250);
  await page.getByRole("button", { name: "Close search" }).tap();
  await expect(box).not.toBeFocused();
  expect(await width()).toBe(44);

  // It stays open over its results, even without the keyboard.
  await box.tap();
  await box.fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await box.press("Enter");
  await expect(box).not.toBeFocused();
  expect(await width()).toBeGreaterThan(250);
  await expect(random).toBeHidden();

  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(random).toBeVisible();
  expect(await width()).toBe(44);
});
