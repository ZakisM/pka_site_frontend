import { expect, openEpisodes, searchBox, test } from "./fixtures";
import type { Page } from "@playwright/test";

type Layer = "list" | "search" | "moments";

declare global {
  var panelSeen: Record<Layer, number>[] | undefined;
}

/** How much of each thing in the panel shows, frame by frame, while `act` and what follows it goes on. */
const watch = async (page: Page, act: () => Promise<void>) => {
  await page.evaluate(() => {
    const seen: Record<Layer, number>[] = [];
    const started = performance.now();
    // It runs in the page, where nothing out here is.
    // eslint-disable-next-line unicorn/consistent-function-scoping
    const shown = (selector: string) => {
      const layer = document.querySelector(`.panel-slide > ${selector}`);
      const style = layer && getComputedStyle(layer);

      return style?.visibility === "visible" ? Number(style.opacity) : 0;
    };
    const look = () => {
      seen.push({
        list: shown(".panel-browse"),
        search: shown("[aria-label='Search']"),
        moments: shown(".panel-layer"),
      });

      if (performance.now() - started < 1400) {
        requestAnimationFrame(look);
      }
    };

    globalThis.panelSeen = seen;
    requestAnimationFrame(look);
  });
  await act();
  await page.waitForTimeout(1500);

  return page.evaluate(() => globalThis.panelSeen ?? []);
};

const expectToGo = (seen: Record<Layer, number>[], layer: Layer) => {
  const shown = seen.map((frame) => frame[layer]);

  expect(shown[0], `${layer} was there`).toBe(1);
  expect(shown.at(-1), `${layer} has gone`).toBe(0);
  expect(
    shown.some((opacity) => opacity > 0.05 && opacity < 0.95),
    `${layer} fades`,
  ).toBe(true);
  // It came back in full once its own fade was over, until everything else was.
  expect(
    shown.every((opacity, frame) => frame === 0 || opacity <= (shown[frame - 1] ?? 1) + 0.01),
    `${layer} doesn't come back`,
  ).toBe(true);
};

const all = async (page: Page) => page.getByRole("button", { name: "All episodes" }).first().click();
const search = async (page: Page) => {
  await searchBox(page).fill("hellraiser");
  await expect(page.locator("[data-hit]")).toHaveCount(2);
};
const close = async (page: Page) => page.getByRole("button", { name: "Close search" }).click();
const pick = async (page: Page) => {
  await search(page);
  await page.waitForTimeout(700);
  await page.locator("[data-hit]").first().click();
};
const tab = (name: string) => async (page: Page) => page.getByRole("button", { name, exact: true }).click();

type Step = (page: Page) => Promise<void>;

const changes: [string, Step[], Step, Layer][] = [
  ["closing the search", [search], close, "search"],
  ["closing the search with Escape", [search], async (page) => page.keyboard.press("Escape"), "search"],
  ["closing results beside the video", [pick], close, "search"],
  ["opening the search", [], search, "moments"],
  ["opening the list", [], all, "moments"],
  ["closing the list", [all], all, "list"],
  ["the list for the search", [search], all, "search"],
  ["the search for the list", [all], search, "list"],
  ["back to the list from the search over it", [all, search], close, "search"],
  ["the results for the episode's own tab", [pick], tab("Now playing"), "search"],
  ["the episode's own tab for the results", [pick, tab("Now playing")], tab("Results"), "moments"],
];

for (const [name, before, act, layer] of changes) {
  test(`${name}: what was in the panel fades out, and stays out`, async ({ page }) => {
    await page.goto("/watch/12");
    await expect(page.locator("aside [data-index='0']")).toBeVisible();

    for (const step of before) {
      // eslint-disable-next-line no-await-in-loop -- one after another
      await step(page);
      // eslint-disable-next-line no-await-in-loop -- one after another
      await page.waitForTimeout(800);
    }

    expectToGo(await watch(page, async () => act(page)), layer);
  });
}

test("changing tabs and panels faster than they move leaves the right one in full", async ({ page }) => {
  await page.goto("/watch/12");
  await pick(page);
  await page.waitForTimeout(700);

  for (const name of ["Now playing", "Results", "Now playing", "Results", "Now playing"]) {
    // eslint-disable-next-line no-await-in-loop -- one after another
    await tab(name)(page);
    // eslint-disable-next-line no-await-in-loop -- one after another
    await page.waitForTimeout(40);
  }

  const shownAt = async () => {
    const seen = await watch(page, async () => page.waitForTimeout(0));

    return seen.at(-1);
  };

  expect(await shownAt()).toEqual({ list: 0, search: 0, moments: 1 });

  await tab("Results")(page);
  await openEpisodes(page);
  await page.waitForTimeout(60);
  await all(page);
  await page.waitForTimeout(60);
  await all(page);
  expect(await shownAt()).toEqual({ list: 1, search: 0, moments: 0 });
  await all(page);
  expect(await shownAt()).toEqual({ list: 0, search: 0, moments: 1 });
  await expect(page.locator("[data-leaving]")).toHaveCount(0);
});

// Each was there in one frame and gone in the next.
test("what is under the video fades out as a wide panel closes", async ({ page }) => {
  await page.goto("/watch/12");
  await all(page);
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const noted: number[] = [];

    const look = () => {
      const timeline = document.querySelector(".timeline");

      noted.push(timeline ? Number(getComputedStyle(timeline).opacity) : 0);
      requestAnimationFrame(look);
    };

    globalThis.noted = noted;
    requestAnimationFrame(look);
  });
  await all(page);
  // The title as it was, over the one that is coming.
  await expect(page.locator(".episode-bar[data-was]")).toBeAttached();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => globalThis.noted?.some((opacity) => opacity > 0.05 && opacity < 0.95))).toBe(true);
  await expect(page.locator(".timeline, .episode-bar[data-was]")).toHaveCount(0);
});
