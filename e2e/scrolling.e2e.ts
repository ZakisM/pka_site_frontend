import {
  TARGET,
  clock,
  expect,
  expectListed,
  searchBox,
  serveEpisodes,
  servePictures,
  test,
  timestampOf,
} from "./fixtures";
import type { Page } from "@playwright/test";

const EPISODES = 600;

const openMany = async (page: Page) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);
};
const list = (page: Page) => page.getByRole("region", { name: "All episodes" });

test("the year picked out is the one in sight, whatever the window's width", async ({ page }) => {
  await openMany(page);
  await list(page).evaluate((element) => element.scrollTo(0, 14_000));

  for (const width of [1200, 1000, 1440, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(400);

    const [picked, inSight] = await list(page).evaluate((element) => {
      const bar = element.querySelector("[aria-label='Jump to a year']");
      const bottom = bar?.getBoundingClientRect().bottom ?? 0;
      const reached = [...element.querySelectorAll("section:not([hidden]) > [data-year]")].findLast(
        (heading) => heading.getBoundingClientRect().top <= bottom + 40,
      );

      return [
        bar?.querySelector("[aria-pressed='true']")?.textContent,
        reached instanceof HTMLElement && reached.dataset.year,
      ];
    });

    expect(picked, `at ${width}px`).toBe(inSight);
  }
});

// The animation carried on while the scrollbar was held, and snapped back at
// the end.
test("the scrollbar taken hold of as the list glides stops it there", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.locator("aside [data-index='2']").click();
  await page.waitForTimeout(1200);
  await page.mouse.move(400, 300);
  await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(30));
  await expect(page.locator("aside [data-active]")).toContainText(clock(30));

  const thumb = page.locator("aside .scrollbar-thumb").first();
  const at = async () => page.locator("aside .moments").evaluate((element) => Math.round(element.scrollTop));

  await expect.poll(at, { intervals: [20] }).toBeGreaterThan(40);

  const box = await thumb.boundingBox();

  await page.mouse.move((box?.x ?? 0) + 6, (box?.y ?? 0) + (box?.height ?? 0) - 4);
  await page.mouse.down();
  await expect(thumb).toHaveAttribute("data-grabbed", "");
  await page.waitForTimeout(40);

  const held = await at();

  await page.waitForTimeout(1000);
  expect(await at()).toBe(held);
  await page.mouse.up();
});

// The thumb jumped each time more results loaded.
test("the scrollbar eases to its new place as more results come in", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const thumb = document.querySelector("[aria-label='Search'] ~ .scrollbar[data-shown='true'] .scrollbar-thumb");
    const eased: number[] = [];

    if (thumb instanceof HTMLElement) {
      const animate = thumb.animate.bind(thumb);

      thumb.animate = (...args) => {
        eased.push(1);

        return animate(...args);
      };
    }

    globalThis.noted = eased;
  });

  const panel = page.getByRole("region", { name: "Search" });
  const height = await panel.evaluate((element) => element.scrollHeight);

  await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect.poll(async () => panel.evaluate((element) => element.scrollHeight)).toBeGreaterThan(height);
  await expect.poll(async () => page.evaluate(() => globalThis.noted?.length ?? 0)).toBeGreaterThan(0);
});

// Thumbnails that only loaded once in sight appeared one by one.
test("the pictures just out of sight are there already", async ({ page }) => {
  await servePictures(page);
  await openMany(page);
  await list(page).evaluate((element) => element.scrollTo(0, 9000));

  const ahead = async () =>
    list(page).evaluate((element) => {
      const { bottom } = element.getBoundingClientRect();
      const images = [...element.querySelectorAll<HTMLImageElement>("[data-wall] img")].filter((image) => {
        const { top } = image.getBoundingClientRect();

        return top > bottom + 600 && top < bottom + 1400;
      });

      return { some: images.length > 4, loaded: images.every((image) => image.complete && image.naturalWidth > 0) };
    });

  await expect.poll(ahead).toEqual({ some: true, loaded: true });
  await expect(list(page).locator("[data-wall] img[loading='lazy']")).toHaveCount(0);
});
