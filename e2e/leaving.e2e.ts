import { everyFrame, fades, onlyFades, opacityWhile } from "./frames";
import { expect, openEpisodes, searchBox, test } from "./fixtures";
import type { Page } from "@playwright/test";

type Layer = "list" | "search" | "moments";

/** How visible each thing in the panel is, frame by frame. */
const watch = async (page: Page, during: () => Promise<unknown>) =>
  everyFrame(page, {
    read: (layers) => {
      const shown = (selector: string) => {
        const layer = document.querySelector(`.panel-slide > ${selector}`);
        const style = layer && getComputedStyle(layer);

        return style?.visibility === "visible" ? Number(style.opacity) : 0;
      };

      return { list: shown(layers.list), search: shown(layers.search), moments: shown(layers.moments) };
    },
    of: { list: ".panel-browse", search: "[aria-label='Search']", moments: ".panel-layer" },
    during,
    afterMs: 1500,
  });

const expectToGo = (seen: Record<Layer, number>[], layer: Layer) => {
  const shown = seen.map((frame) => frame[layer]);

  expect(shown[0], `${layer} was there`).toBe(1);
  expect(shown.at(-1), `${layer} has gone`).toBe(0);
  expect(fades(shown), `${layer} fades`).toBe(true);
  // It reappeared after its own fade had ended, until the rest of the change
  // was over.
  expect(onlyFades(shown), `${layer} doesn't come back`).toBe(true);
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
      await step(page);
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
    await tab(name)(page);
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

// The row and the title disappeared in a single frame.
test("what is under the video fades out as a wide panel closes", async ({ page }) => {
  await page.goto("/watch/12");
  await all(page);
  await page.waitForTimeout(900);

  const seen = await opacityWhile(page, ".timeline", async () => {
    await all(page);
    // A copy of the old title fades out over the new one.
    await expect(page.locator(".episode-bar[data-was]")).toBeAttached();
  });

  expect(fades(seen)).toBe(true);
  await expect(page.locator(".timeline, .episode-bar[data-was]")).toHaveCount(0);
});
