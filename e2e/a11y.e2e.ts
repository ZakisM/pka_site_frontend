import { SOURCE, TARGET, clock, expect, searchBox, test } from "./fixtures";

// Playing a result leaves the results, and focus, where they were, so the
// arrow keys go straight on to the next.
test("playing a result keeps focus in the search box", async ({ page }) => {
  await page.goto("/");

  const box = searchBox(page);

  await box.fill("hellraiser");
  await expect(page.locator("[data-hit]")).toHaveCount(2);
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(`/watch/${SOURCE.episode}?q=hellraiser`);
  await expect(box).toBeFocused();
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(`/watch/${TARGET.episode}?q=hellraiser`);
  await expect(box).toBeFocused();
});

// Panels that aren't showing stay mounted: they must not be reachable.
test("a hidden panel is out of reach of the keyboard and screen readers", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await expect(page.getByRole("complementary", { name: "Moments" })).toBeVisible();
  await page.getByRole("button", { name: "All episodes" }).click();
  await expect(page.getByRole("region", { name: "All episodes" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Moments" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "All episodes" })).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Moments" })).toBeVisible();
});

// Focus stays in the search box while the results change and the arrow keys
// move through them, so a screen reader has to be told about both.
test("the result count and the moment the arrow keys pick are announced", async ({ page }) => {
  await page.goto("/");

  const box = searchBox(page);
  const announced = page.locator("output.sr-only");

  await box.fill("hellraiser");
  await expect(announced.filter({ hasText: "2 moments in 2 episodes" })).toHaveCount(1);
  await box.press("ArrowDown");
  await expect(
    announced.filter({ hasText: `Episode ${SOURCE.episode}, ${clock(SOURCE.index)}, ${SOURCE.description}` }),
  ).toHaveCount(1);
  await box.press("ArrowDown");
  await expect(
    announced.filter({ hasText: `Episode ${TARGET.episode}, ${clock(TARGET.index)}, ${TARGET.description}` }),
  ).toHaveCount(1);

  await box.fill("zzzqqq");
  await expect(announced.filter({ hasText: "Nothing matches “zzzqqq”." })).toHaveCount(1);
});

// New results cleared the highlight but not the position behind it, so Enter
// played whatever was now in that place.
test("Enter plays nothing once the results the arrow keys were on have gone", async ({ page }) => {
  await page.goto("/");

  const box = searchBox(page);

  await box.fill("taylor");
  await expect(page.locator("[data-hit]").first()).toBeVisible();

  const held = Promise.withResolvers<boolean>();

  await page.route(/\/search\?.*sponsors/u, async (route) => {
    await held.promise;
    await route.fallback();
  });
  await box.fill("taylor sponsors");
  await expect(page).toHaveURL(/sponsors/u);
  await box.press("ArrowDown");
  await box.press("ArrowDown");
  await expect(page.locator("[data-selected]")).toHaveCount(1);
  held.resolve(true);
  await expect(page.locator("p", { hasText: "moments in 30 episodes" })).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-selected]")).toHaveCount(0);
  await box.press("Enter");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/^[^?]*\/\?q=/u);
});
