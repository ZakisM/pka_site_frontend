import type { Page, Route } from "@playwright/test";
import { TARGET, clock, expect, playback, playingMoment, seed, test, yearOf } from "./fixtures";

// The episode list's cards.
const cardsOf = (page: Page) => page.getByRole("region", { name: "All episodes" }).locator("a[href^='/watch/']");
const openEpisodes = async (page: Page) => page.getByRole("button", { name: "All episodes" }).click();

test("lists every episode newest first, and jumps to a year", async ({ page }) => {
  await page.goto("/");
  await openEpisodes(page);

  const cards = cardsOf(page);

  await expect(cards).toHaveCount(30);
  await expect(cards.first()).toHaveAttribute("href", "/watch/30");

  const firstYear = String(yearOf(1));
  const jump = page.getByRole("group", { name: "Jump to a year" }).getByRole("button", { name: firstYear });

  await jump.click();
  await expect(jump).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: firstYear, exact: true })).toBeInViewport();
  await expect(page.locator("a[href='/watch/17']")).toBeInViewport();
});

test("the episode list narrows to unfinished or unwatched episodes", async ({ page }) => {
  // Episodes are 12000 seconds long: one part-way, one finished.
  await seed(page, { watched: { 28: 600, 27: 11_990 } });
  await page.goto("/");
  await openEpisodes(page);

  const cards = cardsOf(page);
  const show = (name: string) => page.getByRole("group", { name: "Show" }).getByRole("button", { name });

  await show("Unfinished").click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute("href", "/watch/28");
  await show("Not watched").click();
  await expect(cards).toHaveCount(28);
  await show("All").click();
  await expect(cards).toHaveCount(30);
});

test("a first visit is welcomed, and pressing play starts the newest episode", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Every PKA episode." })).toBeVisible();
  // Shown, but not opened: nothing has been watched yet.
  expect(await page.evaluate(() => localStorage.getItem("recent-episodes"))).toBeNull();

  await page.getByRole("link", { name: "Play the newest episode" }).click();
  await expect(page).toHaveURL("/watch/30");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 0 });
  await expect(page.getByRole("complementary", { name: "Moments" })).toBeVisible();
});

test("home goes back to the last episode, ready where it was left", async ({ page }) => {
  await seed(page, { watched: { 12: 600, 20: 900 } });
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 12");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });
  await expect(page).toHaveTitle("PKA Index");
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
  await expect(cardsOf(page)).toHaveCount(30);
  await expect(same).toBeVisible();
  // Playing on throughout.
  expect(await playback(page)).toEqual({ state: 1, time: 1500 });

  await page.getByRole("link", { name: "PKA Index home" }).click();
  await expect(page).toHaveURL("/");
  await expect(cardsOf(page)).toHaveCount(0);
  expect(await playback(page)).toEqual({ state: 1, time: 1500 });

  await openEpisodes(page);
  await page.locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 0 });
  // Its picture has landed, and the player is back in view.
  await expect(page.locator(".flight")).toHaveCount(0);
  await expect(same).toBeVisible();

  // Back to the list it was picked from.
  await page.goBack();
  await expect(cardsOf(page)).toHaveCount(30);
});

test("an episode that doesn't exist says so", async ({ page }) => {
  await page.goto("/watch/999");

  await expect(page.getByText("That episode isn’t in the index")).toBeVisible();
});

// YouTube's API terms want these notices reachable from every page.
test("the header's (i) opens About & privacy, with YouTube's and Google's terms", async ({ page }) => {
  await page.goto("/watch/1");
  await page.getByRole("link", { name: "About & privacy" }).click();

  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("heading", { name: "About & privacy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/t/terms",
  );
  await expect(page.getByRole("link", { name: "Google Privacy Policy" })).toHaveAttribute(
    "href",
    "https://www.google.com/policies/privacy",
  );
});

// A refetch that fails keeps the episodes it already had: React Query holds on
// to them, and the archive on screen is still right.
test("a failed refetch leaves the archive on screen", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");

  const cards = cardsOf(page);

  await openEpisodes(page);
  await expect(cards.first()).toHaveAttribute("href", "/watch/30");

  // The list goes stale, the API goes down, and it is opened again.
  let failed = 0;

  await page.route("**/api/v1/episodes", async (route) => {
    failed += 1;
    await route.fulfill({ status: 503, body: "" });
  });
  await page.clock.fastForward("10:00");
  await page.getByRole("link", { name: "About & privacy" }).click();
  await expect(page).toHaveURL("/about");
  await page.getByRole("link", { name: "PKA Index home" }).click();
  await openEpisodes(page);

  // The refetch and React Query's three retries all fail.
  await expect
    .poll(async () => {
      await page.clock.runFor(5000);

      return failed;
    })
    .toBeGreaterThanOrEqual(4);
  await page.clock.runFor(5000);

  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeHidden();
  await expect(cards.first()).toHaveAttribute("href", "/watch/30");
});

// The watch page's loader asked for the episode once: a single failed request
// on a shared link showed the error page, though a retry would have worked.
test("an episode whose first request fails opens on the retry", async ({ page }) => {
  let failures = 0;

  await page.route("**/api/v1/episodes/12", async (route) => {
    if (failures === 0) {
      failures += 1;
      await route.fulfill({ status: 503, body: "" });
    } else {
      await route.fallback();
    }
  });
  await page.goto("/watch/12");

  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeHidden();
  await expect(page.getByRole("complementary", { name: "Moments" })).toBeVisible();
  expect(failures).toBe(1);
});

// The id is decoded from the URL: put into the API's path as it was, an
// escaped slash asked a different endpoint and the page crashed on its answer.
test("an episode id is only ever an episode id", async ({ page }) => {
  await page.goto("/watch/..%2Fevents%2Frandom");

  await expect(page.getByText("That episode isn’t in the index")).toBeVisible();
});

// However the browser words a failed request, and for the API's own timeout,
// the page says the API couldn't be reached rather than showing the raw error.
test("an API that never answers is reported as unreachable", async ({ page }) => {
  await page.clock.install();
  await page.route("**/api/v1/episodes/12", async () => {
    // Never answered.
  });
  await page.goto("/watch/12");

  const heading = page.getByRole("heading", { name: "Something went wrong" });

  await expect
    .poll(async () => {
      await page.clock.runFor(30_000);

      return heading.isVisible();
    })
    .toBe(true);
  await expect(page.getByText("We couldn't reach the PKA Index API.")).toBeVisible();
});

// Clearing storage in one tab fires a storage event with no key, which the
// other tabs ignored: they kept the cleared list and wrote it back.
test("storage cleared in another tab stays cleared", async ({ page, context }) => {
  await seed(page, { watched: { 3: 600, 2: 600 } });
  await page.goto("/");
  await openEpisodes(page);
  await expect(page.locator("a[href='/watch/3']")).toBeVisible();

  const other = await context.newPage();

  await other.goto("/about");
  await other.evaluate(() => {
    localStorage.clear();
  });

  // Opening an episode here records it as the only one opened since.
  await page.locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await expect.poll(async () => other.evaluate(() => localStorage.getItem("recent-episodes"))).toBe("[29]");
});

// A route's code that fails to load triggers one reload onto the current
// build. A failure the reload doesn't fix reloaded again, forever.
test("a route's code that never loads reloads once, then says so", async ({ page }) => {
  let loads = 0;

  page.on("load", () => {
    loads += 1;
  });
  await page.route("**/assets/about-*.js", async (route) => route.abort());
  await page.goto("/");
  await page.getByRole("link", { name: "About & privacy" }).click();

  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();

  // Ours, then TanStack Router's own once-per-error reload: then it stops.
  const settled = loads;

  await page.waitForTimeout(2000);
  expect(loads).toBe(settled);
  expect(loads).toBeLessThanOrEqual(3);
});

// The aliases asked the API directly, outside React Query, so they never
// retried: one failed request showed the error page.
test("the latest episode and a random moment open on the retry too", async ({ page }) => {
  const asked = { latest: 0, random: 0 };
  const failFirst = (name: keyof typeof asked) => async (route: Route) => {
    asked[name] += 1;
    await (asked[name] === 1 ? route.fulfill({ status: 503, body: "" }) : route.fallback());
  };

  await page.route("**/api/v1/episodes/latest", failFirst("latest"));
  await page.route("**/api/v1/events/random", failFirst("random"));

  await page.goto("/watch/latest");
  await expect(page).toHaveURL("/watch/30");
  await expect(page.getByRole("complementary", { name: "Moments" })).toBeVisible();
  expect(asked.latest).toBe(2);

  const random = page.getByRole("link", { name: "Random moment" });

  await random.click();
  await expect(page).toHaveURL(`/watch/${TARGET.episode}`);
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(TARGET.index), inView: true });
  expect(asked.random).toBe(2);

  // Asked again every time: a remembered answer would be the same "random" moment.
  await page.goto("/");
  await random.click();
  await expect(page).toHaveURL(`/watch/${TARGET.episode}`);
  expect(asked.random).toBe(3);
});
