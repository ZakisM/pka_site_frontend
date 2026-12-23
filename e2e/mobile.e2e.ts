import { TARGET, clock, expect, playback, playingMoment, searchBox, test, timestampOf, yearOf } from "./fixtures";

test("closing the results keeps the query, and one tap brings them back", async ({ page }) => {
  await page.goto("/");

  const hits = page.locator("[data-hit]");

  await searchBox(page).tap();
  await expect(page.getByText("Find an episode,")).toBeVisible();
  await searchBox(page).fill("hellraiser");
  await expect(hits).toHaveCount(2);
  await page.getByRole("button", { name: "Close" }).tap();
  await expect(hits).toHaveCount(0);

  await searchBox(page).tap();
  await expect(hits).toHaveCount(2);
  await expect(searchBox(page)).toHaveValue("hellraiser");
});

test("a moment plays above the results, with the keyboard put away", async ({ page }) => {
  await page.goto(`/watch/1?q=hellraiser`);
  await page.locator("[data-hit]", { hasText: TARGET.description }).tap();

  await expect(page).toHaveURL(`/watch/${TARGET.episode}?q=hellraiser`);
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: timestampOf(TARGET.index) });
  await expect(searchBox(page)).not.toBeFocused();
  await expect(page.locator("[data-fake-player]")).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Close" }).tap();
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(TARGET.index), inView: true });
});

// The page scrolls under the video, which has to stay on screen, uncovered.
test("the video stays put while the episode list scrolls and jumps", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.getByRole("button", { name: "All episodes" }).tap();

  const year = String(yearOf(1));

  await page.getByRole("group", { name: "Jump to a year" }).getByRole("button", { name: year }).tap();
  await expect(page.locator("a[href='/watch/17']")).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);

  const video = page.locator("[data-fake-player]");

  await expect(video).toBeInViewport({ ratio: 1 });
  expect(
    await video.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();

      return [0.05, 0.5, 0.95].every(
        (down) => document.elementFromPoint(left + width / 2, top + height * down) === element,
      );
    }),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // Picked from far down the list, an episode opens at its top.
  await page.locator("a[href='/watch/16']").tap();
  await expect(page).toHaveURL("/watch/16");
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
});

test("the moments around the one playing, then all of them", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?timestamp=${timestampOf(20)}`);
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(20), inView: true });

  const shown = page.locator("aside [data-index]").filter({ visible: true });

  await expect(shown).toHaveCount(8);
  await expect(shown.first()).toContainText(clock(19));
  await page.getByRole("button", { name: "Show every moment" }).tap();
  await expect(shown).toHaveCount(40);
});

// A tapped element stays :hover on a phone, and the list doesn't follow
// playback while hovered (so it never moves under a mouse), so after one tap
// it stopped following altogether.
test("after tapping a moment, the list keeps following playback", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.locator("aside [data-index='2']").tap();
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(2), inView: true });

  // Playback moves far down the list, with no further taps. Repeated until
  // the player has settled on the tapped moment and lets the jump stand.
  await expect
    .poll(async () => {
      await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(TARGET.index));

      return playingMoment(page);
    })
    .toEqual({ time: clock(TARGET.index), inView: true });
});

test("About & privacy is a tap away on a phone too", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "About & privacy" }).tap();

  await expect(page.getByRole("heading", { name: "About & privacy" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
