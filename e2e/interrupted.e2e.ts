import { expect, openEpisodes, playback, searchBox, seed, test, videoIdOf } from "./fixtures";
import type { Page } from "@playwright/test";

const boxOf = async (page: Page, selector: string) => page.locator(selector).boundingBox();

test("the player fits its place after the window changes size mid-movement", async ({ page }) => {
  await page.goto("/watch/12");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "All episodes" }).click();
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.waitForTimeout(900);
  expect(await boxOf(page, ".stage-player")).toEqual(await boxOf(page, ".stage-frame"));
});

test("a tablet turned after closing the list opens it at its new width", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("/watch/12");
  await openEpisodes(page);
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "All episodes" }).click();
  await page.waitForTimeout(800);
  await page.setViewportSize({ width: 820, height: 1180 });
  await openEpisodes(page);
  await expect(page.getByRole("region", { name: "All episodes" })).toBeVisible();

  const list = await boxOf(page, ".panel-browse");

  expect(list?.width).toBe(820);
});

test("held sideways, a message keeps clear of the player", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/watch/12");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });
  await page.route("**/api/v1/**", async (route) => route.abort());
  await page.getByRole("link", { name: "Random episode" }).click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });

  const notice = await boxOf(page, ".notice-card");
  const player = await boxOf(page, ".stage-player");

  expect(notice?.x ?? 0).toBeGreaterThanOrEqual((player?.x ?? 0) + (player?.width ?? 999));
});

test("with the episode's own tab open, Enter plays no result out of sight", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");
  await page.locator("[data-hit]").nth(1).click();
  await page.getByRole("button", { name: "Now playing" }).click();

  const url = page.url();

  await searchBox(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  expect(page.url()).toBe(url);
  await expect(page.locator("[data-selected]")).toHaveCount(0);
});

test("closing the search from the episode's own tab brings no results back into sight", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");
  await page.locator("[data-hit]").first().click();
  await page.getByRole("button", { name: "Now playing" }).click();
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    globalThis.noted = [];
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        if (target instanceof HTMLElement && target.dataset.leaving !== undefined) {
          globalThis.noted?.push(1);
        }
      }
    }).observe(document.body, { subtree: true, attributeFilter: ["data-leaving"] });
  });
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(page).not.toHaveURL(/q=/u);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => globalThis.noted)).toEqual([]);
});

test("a link to a moment leaves the saved place alone until it plays", async ({ page }) => {
  await seed(page, { watched: { 12: 5418 } });
  await page.goto("/watch/12?timestamp=60");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 60 });
  await page.waitForTimeout(500);

  const saved = async () => page.evaluate((id) => localStorage.getItem(id), videoIdOf(12));

  expect(await saved()).toBe("5418");

  await page.goto("/watch/12?timestamp=1000000000");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 5418 });
  expect(await saved()).toBe("5418");
});

// Without this it jumped to where the last change would have ended, and only
// then turned back.
test("closed while it is still opening, the panel turns back from where it is", async ({ page }) => {
  await page.goto("/watch/12");
  await expect(page.locator("aside [data-index='0']")).toBeVisible();
  await page.waitForTimeout(500);

  const toggle = page.getByRole("button", { name: "All episodes" }).first();
  const [settled = 0, stoppedAt = 0, from = 0] = await toggle.evaluate(async (button) => {
    const glass = document.querySelector(".panel-glass");
    const left = () => glass?.getBoundingClientRect().left ?? 0;
    const frame = async () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    const places = [left()];
    const seen = new Set<Animation>();
    const begun = () =>
      glass?.getAnimations().find((animation) => !seen.has(animation) && animation.playState === "running");

    // Both ways, held still part of the way through and then at the start.
    for (const heldAt of [150, 0]) {
      if (button instanceof HTMLElement) {
        button.click();
      }

      while (!begun()) {
        await frame();
      }

      for (const animation of document.getAnimations()) {
        animation.pause();
        animation.currentTime = heldAt;
        seen.add(animation);
      }

      places.push(left());
    }

    return places;
  });

  expect(Math.abs(stoppedAt - settled)).toBeGreaterThan(40);
  expect(Math.abs(from - stoppedAt)).toBeLessThanOrEqual(2);
});
