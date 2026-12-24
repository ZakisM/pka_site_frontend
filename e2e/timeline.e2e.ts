import { TARGET, expect, openEpisodes, test, timestampOf } from "./fixtures";
import type { Page } from "@playwright/test";

test("beside the episode list, the whole timeline is under the video", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?timestamp=${timestampOf(12)}`);
  await openEpisodes(page);

  const timeline = page.getByRole("region", { name: "Timeline" });
  const list = timeline.locator(".moments");

  await expect(timeline.locator("[data-index='0']")).toBeAttached();
  await expect(timeline.locator("[data-index='12']")).toBeInViewport();
  await expect(timeline.locator(".scrollbar-thumb")).toBeVisible();
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await page.waitForTimeout(700);

  const under = await timeline.boundingBox();
  const beside = await page.locator(".stage-panel").boundingBox();

  expect((under?.y ?? 0) + (under?.height ?? 0)).toBeCloseTo((beside?.y ?? 0) + (beside?.height ?? 1), 0);
  await timeline.locator("[data-index='13']").click();
  await expect(timeline.locator("[data-index='13']")).toHaveAttribute("data-active", "true");
});

// The rows wrap differently as the panel changes width, and the highlight slid
// after its row while everything else was moving.
test("the highlight doesn't move by itself as the list opens and closes", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.locator("aside [data-index='12']").click();
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    globalThis.noted = [];
    document.addEventListener("transitionrun", ({ target }) => {
      if (target instanceof Element && target.matches(".playing-pill, .playing-rows")) {
        globalThis.noted?.push(1);
      }
    });
  });

  const toggle = page.getByRole("button", { name: "All episodes" }).first();

  await toggle.click();
  await page.waitForTimeout(800);
  await toggle.click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => globalThis.noted)).toEqual([]);

  // It is still on its row, and still animates to another one.
  const row = await page.locator("aside [data-index='12']").boundingBox();
  const pill = await page.locator("aside .playing-pill").boundingBox();

  // A row's height is rounded to half a pixel.
  expect(Math.abs((pill?.y ?? 0) - (row?.y ?? 99))).toBeLessThanOrEqual(0.5);
  expect(Math.abs((pill?.height ?? 0) - (row?.height ?? 99))).toBeLessThanOrEqual(0.5);
  await page.locator("aside [data-index='13']").click();
  await expect.poll(async () => page.evaluate(() => globalThis.noted?.length)).toBeGreaterThan(0);
});

interface Seen {
  title: number[];
  row: number[];
  list: number[];
  listShown: string;
  edge: number;
  pageWidth: number;
}

// What is on screen at the very start of the change `act` makes, when nothing
// should have moved yet. It starts watching before `act`, because a busy
// machine could miss the start otherwise.
const seenAtStart = async (page: Page, list: string, act: () => Promise<void>): Promise<Seen> => {
  const watching = page.evaluate(async (selector) => {
    while ((document.querySelector(".panel-glass")?.getAnimations().length ?? 0) === 0) {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }

    const all = document.getAnimations();

    for (const animation of all) {
      animation.pause();
      animation.currentTime = 0;
    }

    const [title = [], row = [], place = [], glass = []] = [
      ".stage-bar",
      ".stage-related",
      selector,
      ".panel-glass",
    ].map((name) => {
      const { x, y } = document.querySelector(name)?.getBoundingClientRect() ?? { x: -1, y: -1 };

      return [Math.round(x), Math.round(y)];
    });
    const element = document.querySelector(selector);
    const style = element ? getComputedStyle(element) : null;
    const seen = {
      title,
      row,
      list: place,
      listShown: `${style?.visibility} ${style?.opacity}`,
      edge: glass[0] ?? 0,
      pageWidth: 0,
    };

    // Later on, a list sliding out past the edge must not widen the page, which
    // would redraw all of it on every frame.
    for (const animation of all) {
      animation.currentTime = 200;
    }

    seen.pageWidth = document.documentElement.scrollWidth - document.documentElement.clientWidth;

    for (const animation of all) {
      animation.play();
    }

    return seen;
  }, list);

  await act();

  return watching;
};

const place = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox();

  return [Math.round(box?.x ?? -2), Math.round(box?.y ?? -2)];
};

// The list disappeared at once and an empty panel shrank in its place, and the
// row of other episodes appeared and disappeared at once too.
for (const [name, list] of [
  ["All episodes", ".panel-browse"],
  ["search", "[aria-label='Search'].panel-scroll"],
] as const) {
  test(`${name} opens out of the moments and shrinks back into them`, async ({ page }) => {
    await page.goto(`/watch/${TARGET.episode}?timestamp=${timestampOf(12)}`);
    await expect(page.locator(".stage-related")).toBeVisible();
    await page.waitForTimeout(500);

    const row = await place(page, ".stage-related");
    const [moments = 0] = await place(page, ".stage-panel");
    const toggle = page.getByRole("button", { name: "All episodes" }).first();

    const opening = await seenAtStart(page, list, async () =>
      name === "search" ? page.locator("[data-search-input]").fill("taylor") : toggle.click(),
    );

    expect(opening.row).toEqual(row);
    expect(opening.edge).toBe(moments);
    expect(opening.list[0]).toBe(moments);
    await page.waitForTimeout(900);
    await expect(page.locator(".stage-related")).toBeHidden();

    const open = await place(page, list);
    const title = await place(page, ".stage-bar");

    const closing = await seenAtStart(page, list, async () =>
      name === "search" ? page.keyboard.press("Escape") : toggle.click(),
    );

    expect(closing.list).toEqual(open);
    expect(closing.listShown).toBe("visible 1");
    expect(closing.edge).toBe(open[0]);
    expect(closing.title).toEqual(title);
    expect(closing.pageWidth).toBe(0);
    await page.waitForTimeout(900);
    await expect(page.locator(list)).toBeHidden();
    await expect(page.locator("aside [data-active]")).toBeInViewport();
    expect(await place(page, ".stage-related")).toEqual(row);
  });
}

test("what is searched for is picked out in the timeline, on the white row too", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?q=taylor&timestamp=${timestampOf(0)}`);

  const timeline = page.getByRole("region", { name: "Timeline" });

  await expect(timeline.locator("button mark").first()).toHaveText(/taylor/iu);
  await expect(timeline.locator(".playing-rows mark").first()).toHaveCSS("color", "rgb(180, 35, 24)");

  // The copy lines up with the rows exactly, however the text is split.
  const heights = async (selector: string) =>
    timeline.locator(selector).evaluateAll((rows) => rows.map((row) => row.clientHeight));

  expect(await heights(".playing-rows .moment")).toEqual(await heights("button.moment"));
});
