import { expect, openEpisodes, searchBox, servePictures, test } from "./fixtures";

// Work that a slow device can't afford, and that goes unnoticed on a fast one.

// Reopening a search laid out every episode loaded so far, which took over a
// second on a slow device. Their heights are remembered now, so those off
// screen can be skipped.
test("results opened again are left out from the first frame, at their own height", async ({ page }) => {
  await page.goto("/watch/30");
  await searchBox(page).fill("taylor");

  const panel = page.getByRole("region", { name: "Search" });
  const groups = panel.locator(".result-group");
  const heights = async () =>
    groups.evaluateAll((all) => all.map((group) => Math.round(group.getBoundingClientRect().height)));

  await expect(groups).toHaveCount(12);
  await expect
    .poll(async () => {
      await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));

      return groups.count();
    })
    .toBe(30);
  await page.waitForTimeout(600);
  await panel.evaluate((element) => element.scrollTo(0, 0));
  await page.waitForTimeout(200);

  const before = await heights();

  await page.keyboard.press("Escape");
  await expect(groups).toHaveCount(0);
  await page.evaluate(() => {
    const noted: number[] = [];

    // Before the first frame is painted.
    new MutationObserver(() => {
      if (document.querySelector(".result-group")) {
        noted.push(document.querySelectorAll(".result-group:not([data-far])").length);
      }
    }).observe(document.body, { subtree: true, childList: true });
    globalThis.noted = noted;
  });
  await searchBox(page).click();
  await expect(groups).toHaveCount(30);

  // Only those within about a screen of the view.
  const [drawn = 0] = (await page.evaluate(() => globalThis.noted)) ?? [];

  expect(drawn).toBeGreaterThan(1);
  expect(drawn).toBeLessThan(15);
  expect(await heights()).toEqual(before);
  await expect(groups.first()).not.toHaveAttribute("data-far");
});

// As inherited properties on the page's root, these made the browser restyle
// the whole page.
test("where the video moves from is no business of the rest of the page", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);

  const from = async (selector: string) =>
    page.locator(selector).evaluate((element) => getComputedStyle(element).getPropertyValue("--player-from"));

  await expect.poll(async () => from("html")).not.toBe("");
  expect(await from("main")).toBe("");
});

test("only one picture lights the page once it has faded in", async ({ page }) => {
  await servePictures(page);
  await page.goto("/watch/30");

  const lights = page.locator(".ambient canvas");

  await expect(lights.last()).toHaveCSS("opacity", "1");
  await openEpisodes(page);
  await page.locator("a[href='/watch/29']").first().click();
  await expect(lights).toHaveCount(2);
  await expect(lights).toHaveCount(1);
  await expect(lights).toHaveCSS("opacity", "1");
});
