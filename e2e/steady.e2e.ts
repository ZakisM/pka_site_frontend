import { SOURCE, TARGET, clock, expect, playback, searchBox, test, timestampOf } from "./fixtures";
import { opacityWhile } from "./frames";

test("a message fades out when dismissed, and stays gone", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");
  await page.route("**/api/v1/episodes/30", async (route) => route.fulfill({ status: 400, json: {} }));
  await page.locator("[data-hit]").first().click();
  await expect(page.getByText("That episode isn’t in the index.")).toBeVisible();
  await page.waitForTimeout(400);

  const seen = await opacityWhile(page, ".notice", async () => page.getByRole("button", { name: "Dismiss" }).click());

  expect(seen[0]).toBe(1);
  expect(seen.some((opacity) => opacity > 0.05 && opacity < 0.95)).toBe(true);
  expect(seen.at(-1)).toBe(-1);
  expect(seen.every((opacity, frame) => frame === 0 || opacity <= (seen[frame - 1] ?? 1) + 0.01)).toBe(true);
});

// It went out and came back in, though nothing about it had changed.
test("closing results beside the video leaves the other episodes under it alone", async ({ page }) => {
  await page.goto("/watch/5");
  await searchBox(page).fill("hellraiser");
  await page.locator("[data-hit]", { hasText: SOURCE.description }).click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");
  await expect(page.getByRole("heading", { name: "In other episodes" })).toBeVisible();
  await page.waitForTimeout(900);

  const seen = await opacityWhile(page, ".stage-related", async () =>
    page.getByRole("button", { name: "Close search" }).click(),
  );

  expect(Math.min(...seen)).toBe(1);
});

test("/ opens the words left in the box again", async ({ page }) => {
  await page.goto("/watch/5");
  await searchBox(page).fill("kyle");
  await expect(page).toHaveURL("/watch/5?q=kyle");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/watch/5");
  await searchBox(page).blur();
  await page.keyboard.press("/");
  await expect(searchBox(page)).toBeFocused();
  await expect(page).toHaveURL("/watch/5?q=kyle");
});

test("a link past the end of an episode is only a link to the episode", async ({ page }) => {
  await page.goto("/watch/5?timestamp=9999999");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });
  await page.waitForTimeout(600);
  expect(await playback(page)).toEqual({ state: 5, time: 0 });
});

test.describe("asked for less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the list is there at once, and the moments don't glide", async ({ page }) => {
    await page.goto(`/watch/${TARGET.episode}`);
    await page.locator("aside [data-index='12']").click();
    await page.mouse.move(400, 300);
    await page.waitForTimeout(600);

    const places = await page.evaluate(async (seconds) => {
      const list = document.querySelector("aside .moments");
      const seen = new Set<number>();
      const until = performance.now() + 900;

      globalThis.fakePlayer?.scrubTo(seconds);

      return new Promise<number>((resolve) => {
        const look = () => {
          seen.add(Math.round(list?.scrollTop ?? 0));

          if (performance.now() < until) {
            requestAnimationFrame(look);
          } else {
            resolve(seen.size);
          }
        };

        look();
      });
    }, timestampOf(30));

    await expect(page.locator("aside [data-active]")).toContainText(clock(30));
    // Where it was, and where it went.
    expect(places).toBe(2);

    const seen = await opacityWhile(page, ".panel-browse", async () =>
      page.getByRole("button", { name: "All episodes" }).click(),
    );

    expect(seen.at(-1)).toBe(1);
    expect(seen.filter((opacity) => opacity > 0.05 && opacity < 0.95)).toEqual([]);
  });
});

test.describe("without YouTube's script", () => {
  test.use({ fakeYouTube: false });

  // Neither here nor failed, it was waited for until a reload.
  test("a script that never answers is given up on", async ({ page }) => {
    // Never answered.
    await page.route("https://www.youtube.com/iframe_api", () => null);
    await page.clock.install();
    await page.goto("/watch/5");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 5");
    await page.clock.runFor(15_000);
    await expect(page.getByText("YouTube’s player didn’t load.")).toHaveCount(0);
    await page.clock.runFor(6000);
    await expect(page.getByText("YouTube’s player didn’t load.")).toBeVisible();
  });
});
