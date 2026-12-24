import { cardsOf, expect, expectListed, serveEpisodes, test, yearOf } from "./fixtures";
import type { Page } from "@playwright/test";

const EPISODES = 600;

const list = (page: Page) => page.getByRole("region", { name: "All episodes" });

test("only the cards near the screen are there, and the list is as tall as all of them", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);

  const seen = await list(page).evaluate(async (element) => {
    const heights = new Set<number>();
    const counts: number[] = [];
    const empty: number[] = [];
    const { left, top, width, height } = element.getBoundingClientRect();
    for (let at = 0; at < element.scrollHeight - element.clientHeight; at += 2500) {
      element.scrollTop = at;
      await new Promise((resolve) => {
        // Once the frame that contains the scroll has been drawn.
        requestAnimationFrame(() => {
          setTimeout(resolve, 0);
        });
      });
      heights.add(element.scrollHeight);
      counts.push(element.querySelectorAll(".episode-card").length);

      const there = [0.3, 0.5, 0.7, 0.9].some((down) =>
        document.elementFromPoint(left + width * 0.3, top + height * down)?.closest(".episode-card"),
      );

      if (!there) {
        empty.push(at);
      }
    }

    return { heights: heights.size, most: Math.max(...counts), empty };
  });

  expect(seen.heights).toBe(1);
  expect(seen.most).toBeLessThan(150);
  expect(seen.empty).toEqual([]);
});

test("a jump to the last year, and a reload there, land on its cards", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);

  const first = String(yearOf(1));

  await page.getByRole("group", { name: "Jump to a year" }).getByRole("button", { name: first }).click();
  await expect(page.getByRole("heading", { name: first, exact: true })).toBeInViewport();
  await expect(page.locator("a[href='/watch/17']")).toBeInViewport();
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.locator("a[href='/watch/17']")).toBeInViewport();
});

test("the keys go on scrolling the list past the card they started from", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);
  await cardsOf(page).first().focus();

  const at = async () => list(page).evaluate((element) => element.scrollTop);

  for (let press = 0; press < 9; press += 1) {
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(220);
  }

  await expect(page.locator("a[href='/watch/600']")).toHaveCount(0);

  const far = await at();

  await page.keyboard.press("PageDown");
  await expect.poll(at).toBeGreaterThan(far);
});

test("a narrower window keeps the list at what was in sight, and its year", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);
  await list(page).evaluate((element) => element.scrollTo(0, 14_000));
  await page.waitForTimeout(400);

  const inSight = async () =>
    list(page).evaluate((element) => {
      const { top, height } = element.getBoundingClientRect();
      const cards = [...element.querySelectorAll("[data-wall] > a")].filter((card) => {
        const box = card.getBoundingClientRect();

        return box.bottom > top && box.top < top + height;
      });

      return cards.map((card) => Number(card.getAttribute("href")?.split("/").at(-1)));
    });
  const before = await list(page).evaluate((element) => {
    const { top } = element.getBoundingClientRect();
    const card = [...element.querySelectorAll("[data-wall] > a")].find(
      (each) => each.getBoundingClientRect().top >= top,
    );

    return Number(card?.getAttribute("href")?.split("/").at(-1));
  });

  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(500);
  expect(await inSight()).toContain(before);
});

test("the wheel works over the scrollbar, and Tab goes on from what is in sight", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);

  const thumb = await page.locator(".scrollbar-browse .scrollbar-thumb").boundingBox();
  const at = async () => list(page).evaluate((element) => element.scrollTop);

  await page.mouse.move((thumb?.x ?? 0) + 6, (thumb?.y ?? 0) + 10);
  await page.mouse.wheel(0, 300);
  await expect.poll(at).toBe(300);

  await cardsOf(page).first().focus();
  await list(page).evaluate((element) => element.scrollTo(0, 12_000));
  await expect(list(page)).toBeFocused();
  await page.waitForTimeout(300);
  await page.keyboard.press("Tab");
  await page.waitForTimeout(500);
  expect(Math.abs((await at()) - 12_000)).toBeLessThan(400);
  await expect(page.locator("[data-wall] > a:focus")).toBeInViewport();
});

// Chrome before 125 ignored a height that used round(), so the years collapsed
// onto each other.
test("a browser that can't round in CSS makes each year as tall", async ({ page }) => {
  await serveEpisodes(page, EPISODES);

  const heights = async () => {
    await page.goto("/?browse=true");
    await expect(page.locator(".episode-card").first()).toBeVisible();

    return page
      .locator("[data-wall]")
      .evaluateAll((walls) => walls.map((wall) => Math.round(wall.getBoundingClientRect().height)));
  };
  const tall = await heights();

  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    const css = await response.text();

    await route.fulfill({ response, body: css.replaceAll("round(", "unknown(") });
  });
  expect(Math.min(...tall)).toBeGreaterThan(300);
  expect(await heights()).toEqual(tall);
});

// The browser scrolls without waiting for JavaScript: with as little ready in
// both directions, a fast scroll ran past the last card into empty space.
test("scrolled fast, more cards are ready ahead than behind", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.goto("/");
  await expectListed(page, EPISODES);

  const { ahead, behind } = await list(page).evaluate(async (element) => {
    for (let frame = 0; frame < 25; frame += 1) {
      element.scrollTop += 400;
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }

    const view = element.getBoundingClientRect();
    const cards = [...element.querySelectorAll("[data-wall] > a")].map((card) => card.getBoundingClientRect());

    return {
      ahead: Math.max(...cards.map(({ bottom }) => bottom)) - view.bottom,
      behind: view.top - Math.min(...cards.map(({ top }) => top)),
    };
  });

  expect(ahead).toBeGreaterThan(behind + 900);
});

// All at once, they made the first frames of an opening list late.
test("a list just opened fills in over several frames", async ({ page }) => {
  await serveEpisodes(page, EPISODES);
  await page.addInitScript(() => {
    const noted: number[] = [];
    const look = () => {
      const there = document.querySelectorAll("[data-wall] > a").length;

      if (there > 0 && noted.at(-1) !== there) {
        noted.push(there);
      }

      requestAnimationFrame(look);
    };

    globalThis.noted = noted;
    look();
  });
  await page.goto("/");
  await expectListed(page, EPISODES);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => globalThis.noted?.length ?? 0)).toBeGreaterThan(2);
});
