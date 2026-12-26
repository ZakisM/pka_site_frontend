import { TARGET, expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

// The page used to scroll wherever the panel was beside the video, and took the
// video with it.
const SCREENS = [
  { name: "a phone upright", width: 390, height: 664 },
  { name: "a phone sideways", width: 844, height: 390 },
  { name: "a foldable unfolded and upright", width: 750, height: 720 },
  { name: "a foldable unfolded and sideways", width: 832, height: 640 },
];

const videoTop = async (page: Page) => (await page.locator(".stage-video").boundingBox())?.y;

for (const { name, width, height } of SCREENS) {
  test(`on ${name}, the video stays put when the page is scrolled`, async ({ page }) => {
    await page.setViewportSize({ width, height });

    for (const address of [`/watch/${TARGET.episode}`, `/watch/${TARGET.episode}?browse=true`]) {
      await page.goto(address);
      await expect(page.locator("[data-fake-player]")).toBeVisible();
      await page.waitForTimeout(600);

      const before = await videoTop(page);

      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(100);
      expect(await videoTop(page)).toBe(before);
    }
  });
}

test("unfolded, the other episodes scroll by themselves under the video", async ({ page }) => {
  await page.setViewportSize({ width: 750, height: 720 });
  await page.goto(`/watch/${TARGET.episode}`);

  const last = page.locator(".stage-related a").last();

  await expect(last).toBeAttached();
  await expect(last).not.toBeInViewport();

  const before = await videoTop(page);

  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.9 });
  expect(await videoTop(page)).toBe(before);
});
