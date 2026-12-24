import { expect, openEpisodes, searchBox, test } from "./fixtures";

// What a slow device can't afford, and a fast one doesn't show.

// Opened again, every episode loaded so far was laid out at once: over a second
// on a slow device. They are known by now to be out of sight, and how tall.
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

    // As soon as they are in the page, before it is drawn.
    new MutationObserver(() => {
      if (document.querySelector(".result-group")) {
        noted.push(document.querySelectorAll(".result-group:not([data-far])").length);
      }
    }).observe(document.body, { subtree: true, childList: true });
    globalThis.noted = noted;
  });
  await searchBox(page).click();
  await expect(groups).toHaveCount(30);

  // Those in sight, and a screen on, and no more.
  const [drawn = 0] = (await page.evaluate(() => globalThis.noted)) ?? [];

  expect(drawn).toBeGreaterThan(1);
  expect(drawn).toBeLessThan(15);
  expect(await heights()).toEqual(before);
  await expect(groups.first()).not.toHaveAttribute("data-far");
});

// Set on the page's root and passed on, each had the whole page styled again.
test("where the video moves from is no business of the rest of the page", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);

  const from = async (selector: string) =>
    page.locator(selector).evaluate((element) => getComputedStyle(element).getPropertyValue("--player-from"));

  await expect.poll(async () => from("html")).not.toBe("");
  expect(await from("main")).toBe("");
});

test("only one picture lights the page once it has faded in", async ({ page }) => {
  await page.route(/ytimg\.com/u, async (route) => {
    await route.fulfill({
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="#a33"/></svg>',
    });
  });
  await page.goto("/watch/30");

  const lights = page.locator(".ambient canvas");

  await expect(lights.last()).toHaveCSS("opacity", "1");
  await openEpisodes(page);
  await page.locator("a[href='/watch/29']").first().click();
  await expect(lights).toHaveCount(2);
  await expect(lights).toHaveCount(1);
  await expect(lights).toHaveCSS("opacity", "1");
});
