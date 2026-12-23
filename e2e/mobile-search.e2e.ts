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
