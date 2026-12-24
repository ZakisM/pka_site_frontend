import { clock, expect, playback, test } from "./fixtures";
import type { Page } from "@playwright/test";

const PLAYING = 1;
const BUFFERING = 3;

/** Picks an episode on a connection too slow to start it. */
const pickSlowly = async (page: Page) => {
  await page.goto("/watch/5");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });
  await page.evaluate(() => {
    const { fakePlayer } = globalThis;

    if (fakePlayer) {
      fakePlayer.loadVideoById = (id, seconds) => {
        Object.assign(fakePlayer, { videoId: id, time: seconds, state: 3 });
      };
    }
  });
  await page.getByRole("button", { name: "All episodes" }).click();
  await page.getByRole("region", { name: "All episodes" }).locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await expect.poll(async () => playback(page)).toMatchObject({ state: BUFFERING });
  await page.waitForTimeout(2000);
};

// The scrub was mistaken for YouTube ignoring the start time, and put back to
// 0.
test("scrubbing an episode that is still buffering starts it there", async ({ page }) => {
  await pickSlowly(page);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(3000));
  await page.waitForTimeout(1600);
  expect(await playback(page)).toEqual({ state: PLAYING, time: 3000 });
});

test("a moment picked while buffering is gone to, wherever the video starts", async ({ page }) => {
  await pickSlowly(page);
  // Drop the seek, as YouTube can while a video loads.
  await page.evaluate(() => {
    Object.assign(globalThis.fakePlayer ?? {}, { seekTo: () => null, playVideo: () => null });
  });
  await page.locator("aside [data-index='2']").click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    Reflect.deleteProperty(globalThis.fakePlayer ?? {}, "seekTo");
    Reflect.deleteProperty(globalThis.fakePlayer ?? {}, "playVideo");
    globalThis.fakePlayer?.scrubTo(50);
  });
  await expect.poll(async () => playback(page)).toEqual({ state: PLAYING, time: 600 });
});

// The highlight stayed on the first moment until the video had loaded.
test("jumping ahead just after it starts moves the highlight while that loads", async ({ page }) => {
  await pickSlowly(page);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(0));
  await page.waitForTimeout(60);
  // YouTube reports the new position once, and then nothing until it plays.
  await page.evaluate(() => Object.assign(globalThis.fakePlayer ?? {}, { time: 3000, state: 3 }));
  await expect(page.locator("aside [data-active]")).toContainText(clock(10));
  expect(await playback(page)).toEqual({ state: BUFFERING, time: 3000 });
});
