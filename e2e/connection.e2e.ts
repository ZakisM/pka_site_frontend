import { continueCards, expect, expectListed, playback, seed, test, videoIdOf } from "./fixtures";
import type { Page } from "@playwright/test";

// Slow, absent, and lost half way: what is on screen stays, and nothing
// animates before what it is about has arrived.

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="red"/></svg>';

const servePictures = async (page: Page) =>
  page.route("https://i.ytimg.com/**", async (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
      body: PICTURE,
    }),
  );

const cutOff = async (page: Page, url: string) => {
  await page.route(url, async (route) => route.abort());
  await page.context().setOffline(true);
};

const reconnect = async (page: Page, url: string) => {
  await page.unroute(url);
  await page.context().setOffline(false);
};

const notice = (page: Page) => page.getByText("That didn’t load. Check your connection.");
const stage = (page: Page) => page.locator(".stage");

test("nothing moves until a slow episode has arrived", async ({ page }) => {
  await servePictures(page);

  const { promise: arrived, resolve: arrive } = Promise.withResolvers<null>();

  await page.route("**/api/v1/episodes/29", async (route) => {
    await arrived;
    await route.fallback();
  });
  await page.goto("/");

  const card = page.locator("a[href='/watch/29']").first();

  await expect(card.locator("img")).toHaveCSS("opacity", "1");
  await card.click();
  await expect(card).toHaveAttribute("aria-busy", "true");
  await page.waitForTimeout(700);
  await expect(stage(page)).toHaveAttribute("data-panel", "browse");
  await expect(page).toHaveURL("/");

  arrive(null);
  await expect(page).toHaveURL("/watch/29");
  await expect(stage(page)).toHaveAttribute("data-panel", "moments");
});

test("the last of two episodes picked is the one that opens", async ({ page }) => {
  await page.route("**/api/v1/episodes/29", async (route) => {
    await page.waitForTimeout(900);
    await route.fallback();
  });
  await page.goto("/");
  await page.locator("a[href='/watch/29']").first().click();
  await page.locator("a[href='/watch/28']").first().click();
  await expect(page).toHaveURL("/watch/28");
  await page.waitForTimeout(1100);
  await expect(page).toHaveURL("/watch/28");
});

test("picked offline, the video plays on, and the episode opens once back", async ({ page }) => {
  await seed(page, { watched: { 12: 600 } });
  await page.goto("/");
  await expect(continueCards(page)).toHaveCount(1);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(600));

  const url = "**/api/v1/episodes/29";

  await cutOff(page, url);
  await page.locator("a[href='/watch/29']").first().click();
  await expect(notice(page)).toBeVisible();
  await expect(stage(page)).toHaveAttribute("data-panel", "browse");
  expect(await playback(page)).toEqual({ state: 1, time: 600 });

  // Again by hand: still nothing, and it still says so.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(notice(page)).toBeVisible();

  await reconnect(page, url);
  await expect(page).toHaveURL("/watch/29");
  await expect(notice(page)).toHaveCount(0);
});

test("a link that doesn't load leaves the video playing, and Try again opens it", async ({ page }) => {
  await page.goto("/watch/5");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });
  // Nobody presses play and scrubs sooner, and until then the player isn't
  // believed about where it is (UNSTARTED_MS in player/controller).
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    globalThis.fakePlayer?.scrubTo(700);

    const host = document.querySelector<HTMLElement>("[data-fake-player]");

    if (host) {
      host.dataset.same = "true";
    }
  });

  const url = "**/api/v1/events/random";

  // An answer that isn't worth asking for again.
  await page.route(url, async (route) => route.fulfill({ status: 429 }));
  await page.getByRole("link", { name: "Random moment" }).click();
  await expect(notice(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 5");
  await expect(page.locator("[data-same]")).toHaveCount(1);
  expect(await playback(page)).toEqual({ state: 1, time: 700 });

  await page.unroute(url);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 12");
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator("[data-same]")).toHaveCount(1);
});

test("going somewhere else drops the message", async ({ page }) => {
  await page.goto("/");
  await expectListed(page, 30);
  await cutOff(page, "**/api/v1/episodes/29");
  await page.locator("a[href='/watch/29']").first().click();
  await expect(notice(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/watch/30");
  await expect(notice(page)).toHaveCount(0);
});

test("pictures lost with the connection load when it is back", async ({ page }) => {
  const connection = { up: false };

  // One route throughout: taking one away while it answers a picture fails that request twice.
  await page.route("https://i.ytimg.com/**", async (route) =>
    connection.up
      ? route.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: PICTURE,
        })
      : route.abort(),
  );
  await page.goto("/");

  const image = page.locator("a[href='/watch/29'] img").first();

  await expect(page.locator("a[href='/watch/29']").first()).toContainText("29");
  await expect(image).toHaveCount(0);
  connection.up = true;
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await expect(image).toHaveCSS("opacity", "1");
  await expect(image).toHaveAttribute("src", new RegExp(videoIdOf(29), "u"));
});

// The address was left at the alias: a search after it was thrown away for a
// random episode once the connection was back.
test("a random pick that failed isn't in the way of what comes next", async ({ page }) => {
  const url = "**/api/v1/episodes/random";

  await page.goto("/watch/5");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guest number 5");
  await cutOff(page, url);
  await page.getByRole("link", { name: "Random episode" }).click();
  await expect(notice(page)).toBeVisible();
  await expect(page).toHaveURL("/watch/5");
  await page.locator("[data-search-input]").fill("taylor");
  await expect(page).toHaveURL("/watch/5?q=taylor");
  await page.unroute(url);
  await page.evaluate(() => globalThis.dispatchEvent(new Event("online")));
  await page.waitForTimeout(500);
  await expect(page).toHaveURL("/watch/5?q=taylor");
});

// The second press was taken for the first again, which had been given up on.
test("asked for again from another page, a random moment opens", async ({ page }) => {
  await page.route("**/api/v1/events/random", async (route) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 1500);
    });
    await route.fallback();
  });
  await page.goto("/watch/5");
  await page.getByRole("link", { name: "Random moment" }).click();
  await page.getByRole("button", { name: "All episodes" }).first().click();
  await expect(page).toHaveURL(/browse=true/u);
  await page.getByRole("link", { name: "Random moment" }).click();
  // TARGET's, whichever is asked for.
  await expect(page).toHaveURL(/\/watch\/12\b/u);
});
