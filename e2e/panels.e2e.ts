import {
  SOURCE,
  TARGET,
  cardsOf,
  clock,
  expect,
  expectListed,
  openEpisodes,
  playback,
  playingMoment,
  searchBox,
  seed,
  test,
} from "./fixtures";

// The panels beside the video: moments, search and every episode.

const PLAYING = 1;

test("/ focuses the search, and nothing changes until something is typed", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await expect(page.locator("aside [data-index='5']")).toBeVisible();
  await page.keyboard.press("/");
  await expect(searchBox(page)).toBeFocused();
  await expect(searchBox(page)).toHaveValue("");
  await searchBox(page).click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "moments");

  await searchBox(page).fill("Bears");
  await expect(page.locator("p", { hasText: "Nothing matches “Bears”." })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(`/watch/${TARGET.episode}`);
  await expect(page.locator("aside [data-index='5']")).toBeVisible();
});

test("searching from the episode list, closing the results returns to it", async ({ page }) => {
  await seed(page, { watched: { 29: 600 } });
  await page.goto("/");

  const list = page.getByRole("region", { name: "All episodes" });

  await expect(list).toBeVisible();
  await searchBox(page).fill("hellraiser");
  await expect(page.locator("[data-hit]")).toHaveCount(2);
  await expect(list).toHaveCount(0);
  await searchBox(page).press("Escape");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL("/watch/29");
});

test("over an episode, the video plays on beside the results", async ({ page }) => {
  await page.goto(`/watch/${SOURCE.episode}`);
  await page.locator(`aside [data-index='${SOURCE.index}']`).click();
  await expect.poll(async () => playback(page)).toEqual({ state: PLAYING, time: SOURCE.index * 300 });

  const box = searchBox(page);

  await box.fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await playback(page)).toEqual({ state: PLAYING, time: SOURCE.index * 300 });
  // The panel is beside the player, not over it: whatever is at the player's
  // middle and edges belongs to the player.
  expect(
    await page.locator("[data-fake-player]").evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();

      return [0.02, 0.5, 0.98].every((across) =>
        [0.02, 0.5, 0.98].every(
          (down) => document.elementFromPoint(left + width * across, top + height * down) === element,
        ),
      );
    }),
  ).toBe(true);

  await box.press("Escape");
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(SOURCE.index), inView: true });
  expect(await playback(page)).toEqual({ state: PLAYING, time: SOURCE.index * 300 });
});

test("the highlight sits on the playing moment, and follows it", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);

  // How far the highlight is from the row it should be behind.
  const offBy = async () =>
    page.locator("aside").evaluate((aside) => {
      const row = aside.querySelector("[data-active]")?.getBoundingClientRect();
      const pill = aside.querySelector(".playing-pill")?.getBoundingClientRect();

      return row && pill ? Math.round(Math.abs(row.top - pill.top) + Math.abs(row.height - pill.height)) : -1;
    });

  await page.locator("aside [data-index='5']").click();
  await expect.poll(offBy).toBe(0);
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(6), inView: true });
  await expect.poll(offBy).toBe(0);

  // The panel changes width, and rows with it.
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(offBy).toBe(0);
});

test("playing a result gives the video the room, and keeps the result in place", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?q=kyle`);

  const stage = page.locator(".stage");
  const width = async () =>
    page.locator(".stage-frame").evaluate((frame) => (frame instanceof HTMLElement ? frame.offsetWidth : 0));
  const hit = page.locator("[data-hit]").nth(12);

  await hit.scrollIntoViewIfNeeded();
  await expect(stage).toHaveAttribute("data-panel", "search");

  const before = await hit.boundingBox();
  const small = await width();

  await hit.click();
  await expect(stage).toHaveAttribute("data-panel", "results");
  expect(await width()).toBeGreaterThan(small * 1.5);
  await page.waitForTimeout(600);

  const after = await hit.boundingBox();

  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(3);

  // The next one leaves everything where it is.
  await page.locator("[data-hit]").nth(13).click();
  await expect(stage).toHaveAttribute("data-panel", "results");

  // Another search has the width again.
  await searchBox(page).fill("woody");
  await expect(stage).toHaveAttribute("data-panel", "search");
});

// Taking the iframe out of the page ends it, so every panel, and every
// episode, has to be shown around the same one.
test("the player is never replaced as panels and episodes change", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.locator("aside [data-index='5']").click();
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 1500 });
  await page.evaluate(() => {
    const player = document.querySelector<HTMLElement>("[data-fake-player]");

    if (player) {
      player.dataset.kept = "true";
    }
  });

  const same = page.locator("[data-kept]");

  await openEpisodes(page);
  await expectListed(page, 30);
  await expect(same).toBeVisible();
  // Playing on throughout.
  expect(await playback(page)).toEqual({ state: 1, time: 1500 });

  await page.keyboard.press("Escape");
  await expect(cardsOf(page)).toHaveCount(0);
  await page.getByRole("link", { name: "PKA Index home" }).click();
  await expect(page).toHaveURL("/");
  expect(await playback(page)).toEqual({ state: 1, time: 1500 });

  await openEpisodes(page);
  await page.locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 0 });
  await expect(same).toBeVisible();

  // Back to the list it was picked from.
  await page.goBack();
  await expectListed(page, 30);
});

// Sideways or unfolded there is room for the panel beside the video; upright
// there isn't. YouTube allows no player under 200px either way.
const DEVICES = [
  { name: "a phone upright", width: 390, height: 844, beside: false },
  { name: "a small phone sideways", width: 667, height: 375, beside: true },
  { name: "a phone sideways", width: 844, height: 390, beside: true },
  { name: "a foldable unfolded", width: 791, height: 720, beside: true },
  // As their browsers show them: with the toolbars, then with them scrolled away.
  { name: "a foldable unfolded and upright", width: 750, height: 720, beside: true },
  { name: "a narrower foldable unfolded and upright", width: 690, height: 716, beside: true },
  { name: "a narrower foldable without its toolbars", width: 690, height: 796, beside: true },
  { name: "a small tablet upright", width: 744, height: 954, beside: false },
  { name: "a tablet upright", width: 820, height: 1180, beside: false },
  { name: "a tablet sideways", width: 1180, height: 820, beside: true },
];

for (const { name, width, height, beside } of DEVICES) {
  test(`${name} has the episode list ${beside ? "beside" : "under"} the video`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/watch/${TARGET.episode}?browse=true`);
    await expect(cardsOf(page).first()).toBeVisible();
    // The video glides to its size.
    await page.waitForTimeout(800);

    const video = await page.locator(".stage-frame").boundingBox();
    const list = await page.locator(".episode-wall").first().boundingBox();

    expect(video?.width).toBeGreaterThanOrEqual(200);
    expect(video?.height).toBeGreaterThanOrEqual(200);
    expect((list?.x ?? 0) >= (video?.x ?? 0) + (video?.width ?? 0)).toBe(beside);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // It must stay as large when results open.
    await page.goto(`/watch/${TARGET.episode}?q=kyle`);
    await expect(page.locator("[data-hit]").first()).toBeVisible();
    await page.waitForTimeout(800);

    const searching = await page.locator(".stage-frame").boundingBox();

    expect(searching?.width).toBeGreaterThanOrEqual(200);
    expect(searching?.height).toBeGreaterThanOrEqual(200);

    // And once one of them is played.
    await page.locator("[data-hit]").first().click();
    await expect(page.locator(".stage[data-panel='results']")).toBeVisible();
    await page.waitForTimeout(800);

    const played = await page.locator(".stage-frame").boundingBox();

    expect(played?.width).toBeGreaterThanOrEqual(200);
    expect(played?.height).toBeGreaterThanOrEqual(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

// It was a word by itself on the left, with the others as icons on the right.
for (const width of [690, 750, 899]) {
  test(`at ${width}px wide, All episodes is an icon beside the other two`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/watch/${TARGET.episode}`);

    const button = page.getByRole("button", { name: "All episodes" });

    await expect(button).toHaveCount(1);

    const all = await button.boundingBox();
    const random = await page.getByRole("link", { name: "Random episode" }).boundingBox();

    expect(all?.y).toBe(random?.y);
    expect(all?.width).toBe(random?.width);
    expect((random?.x ?? 0) - ((all?.x ?? 0) + (all?.width ?? 0))).toBeLessThanOrEqual(8);
  });
}
