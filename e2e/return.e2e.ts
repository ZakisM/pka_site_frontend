import {
  TARGET,
  cardsOf,
  continueCards,
  expect,
  expectListed,
  openEpisodes,
  playback,
  playingMoment,
  searchBox,
  seed,
  test,
  videoIdOf,
} from "./fixtures";
import type { Page } from "@playwright/test";

// Resuming an episode, and returning to where things were left.

const savedAt = async (page: Page, episode: number) =>
  page.evaluate((id) => localStorage.getItem(id), videoIdOf(episode));

test("the card of the episode already in the player plays it", async ({ page }) => {
  await seed(page, { watched: { 12: 600, 20: 9000 } });
  await page.goto("/");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });
  await continueCards(page).first().click();
  await expect(page).toHaveURL("/watch/12");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 600 });
});

test("Continue watching is one row, however many there are", async ({ page }) => {
  await seed(page, { watched: Object.fromEntries([3, 5, 8, 12, 16, 20, 24].map((number) => [number, 600])) });
  await page.goto("/");
  await expect(continueCards(page).first()).toBeVisible();

  const tops = await continueCards(page).evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));

  expect(tops.length).toBeGreaterThan(1);
  expect(new Set(tops).size).toBe(1);
});

test("the logo keeps this tab's video, whatever another opens", async ({ page, context }) => {
  await page.goto("/watch/12");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });
  // Until then the controller doesn't trust the position the player reports
  // (UNSTARTED_MS).
  await page.waitForTimeout(1800);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(700));

  const other = await context.newPage();

  await other.goto("/watch/5");
  await expect(other.getByRole("heading", { level: 1 })).toContainText("guest number 5");
  await page.getByRole("link", { name: "PKA Index home" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 12");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 700 });
});

test("an episode waiting to be played goes on from where another tab got to", async ({ page, context }) => {
  await context.addInitScript((id) => {
    if (localStorage.getItem(id) === null) {
      localStorage.setItem(id, "600");
      localStorage.setItem("recent-episodes", "[12]");
    }
  }, videoIdOf(12));
  await page.goto("/");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });

  const other = await context.newPage();

  await other.goto("/about");
  await other.evaluate((id) => localStorage.setItem(id, "6000"), videoIdOf(12));
  await page.waitForTimeout(400);
  // The viewer presses play inside YouTube's player, which is still at 600.
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(600));
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 6000 });
  expect(Number(await savedAt(page, 12))).toBeGreaterThanOrEqual(6000);
});

test("a slow first load shows the page's shape", async ({ page }) => {
  await page.route("**/api/v1/episodes/*", async (route) => {
    await page.waitForTimeout(1200);
    await route.fallback();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator(".app-header")).toBeVisible();
  await expect(page.locator(".stage[data-panel='browse'] .pka-sk").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".app-header")).toHaveCount(1);
  await expect(page.locator(".stage")).toHaveCount(1);
});

test("filtering and going back lists every episode again, pictures and all", async ({ page }) => {
  await seed(page, { watched: { 12: 600 } });
  await page.goto("/");
  await expectListed(page, 30);
  await page.getByRole("button", { name: "Unfinished" }).click();
  await expectListed(page, 1);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expectListed(page, 30);
  await expect(cardsOf(page).first()).toBeVisible();
});

test("the list closes at the first ask after a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/");
  await page.reload();
  await expectListed(page, 30);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/watch/30");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL("/watch/30");
});

test("closing the list twice at once stays on the page", async ({ page }) => {
  await page.goto("/watch/3");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/watch/12");
  await openEpisodes(page);
  await expectListed(page, 30);
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((each) => each.textContent === "All episodes");

    button?.click();
    button?.click();
  });
  await expect(page).toHaveURL("/watch/12");
  await page.waitForTimeout(400);
  await expect(page).toHaveURL("/watch/12");
});

for (const path of ["/about", "/watch/999"]) {
  test(`search and the episode list open from ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await searchBox(page).pressSequentially("hellraiser", { delay: 30 });
    await expect(page.locator("[data-hit]")).toHaveCount(2);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "All episodes" }).click();
    await expectListed(page, 30);
  });
}

test("closing the results keeps the moment picked from them", async ({ page }) => {
  await page.goto("/");
  await page.route(`**/api/v1/episodes/${TARGET.episode}`, async (route) => {
    await page.waitForTimeout(700);
    await route.fallback();
  });
  await searchBox(page).fill("watches hellraiser");
  await page.locator("[data-hit]").first().click();
  await expect(page).toHaveURL(new RegExp(`/watch/${TARGET.episode}`, "u"));
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: TARGET.index * 300 });
});

test("sampling an episode's moments is one step to go back through", async ({ page }) => {
  await page.goto("/watch/5");
  await searchBox(page).fill("kyle");

  const hits = page.locator("[data-hit]");

  await hits.nth(0).click();
  await expect(page).toHaveURL("/watch/30?q=kyle");
  await hits.nth(1).click();
  await hits.nth(2).click();
  await expect(hits.nth(2)).toHaveAttribute("data-active", "true");
  await page.goBack();
  await expect(page).toHaveURL("/watch/5?q=kyle");
});

test("closing a shared search keeps its words in the box", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/watch/5");
  await expect(searchBox(page)).toHaveValue("kyle");
});

test("a finished episode that never starts stays watched", async ({ page }) => {
  await seed(page, { watched: { 20: 600, 12: 11_990 } });
  await page.goto("/watch/20");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });
  await page.evaluate(() => {
    if (globalThis.fakePlayer) {
      // Loaded but never playing: blocked, or showing an advert.
      globalThis.fakePlayer.getPlayerState = () => -1;
    }
  });
  await openEpisodes(page);
  await page.getByRole("region", { name: "All episodes" }).evaluate((list) => list.scrollTo(0, list.scrollHeight));
  await cardsOf(page).and(page.locator("[href='/watch/12']")).click();
  await expect(page).toHaveURL("/watch/12");
  await page.waitForTimeout(800);
  expect(await savedAt(page, 12)).toBe("11990");
});

test("the list is where it was after a reload, and after About", async ({ page }) => {
  await page.goto("/");
  await expectListed(page, 30);

  const list = page.getByRole("region", { name: "All episodes" });
  const at = async () => list.evaluate((element) => Math.round(element.scrollTop));

  await list.evaluate((element) => element.scrollTo(0, 700));
  await expect.poll(at).toBe(700);
  await page.waitForTimeout(100);
  await page.reload();
  await expect.poll(at).toBe(700);
  await page.getByRole("link", { name: "About & privacy" }).first().click();
  await expect(page).toHaveURL("/about");
  await page.goBack();
  await expect.poll(at).toBe(700);
});

test("a link near the end of an episode shows the moment it is to", async ({ page }) => {
  await page.goto("/watch/12?timestamp=11900");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 11_900 });

  const { time } = await playingMoment(page);

  expect(time).toBe("3:15:00");
});

test("a card opened with the keyboard leaves the keyboard on the episode", async ({ page }) => {
  await page.goto("/");
  await expectListed(page, 30);
  await page.getByRole("button", { name: "Not watched" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/watch\/\d+$/u);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("a result that isn't in the index any more says so", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");
  await page.route("**/api/v1/episodes/30", async (route) => route.fulfill({ status: 404, json: {} }));
  await page.locator("[data-hit]").first().click();
  await expect(page.getByText("That episode isn’t in the index.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 5");
});

// The scrub was mistaken for a lost seek, and put back.
test("scrubbing an episode that was never pressed starts it there", async ({ page }) => {
  await seed(page, { watched: { 12: 600 } });
  await page.goto("/watch/12");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(3000));
  await page.waitForTimeout(1500);
  expect(await playback(page)).toEqual({ state: 1, time: 3000 });
  expect(await savedAt(page, 12)).toBe("3000");
});
