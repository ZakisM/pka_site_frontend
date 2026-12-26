import {
  TARGET,
  clock,
  expect,
  expectListed,
  playback,
  playingMoment,
  searchBox,
  serveEpisodes,
  test,
  timestampOf,
  yearOf,
} from "./fixtures";

test("closing the results keeps the query, and one tap brings them back", async ({ page }) => {
  await page.goto("/");

  const hits = page.locator("[data-hit]");

  await searchBox(page).tap();
  await searchBox(page).fill("hellraiser");
  await expect(hits).toHaveCount(2);
  await page.getByRole("button", { name: "Close", exact: true }).tap();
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
  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(TARGET.index), inView: true });
});

// The list scrolls under the video, which has to stay on screen, uncovered.
test("the video stays put while the episode list scrolls and jumps", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.getByRole("button", { name: "All episodes" }).tap();

  const year = String(yearOf(1));

  await page.getByRole("group", { name: "Jump to a year" }).getByRole("button", { name: year }).tap();
  await expect(page.locator("a[href='/watch/17']")).toBeInViewport();
  expect(await page.locator(".panel-browse").evaluate((list) => list.scrollTop)).toBeGreaterThan(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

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
  await expect.poll(async () => page.locator("aside").evaluate((card) => card.scrollTop)).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
});

// Its words had a fixed height, which larger text didn't fit in.
test("an episode's title and date fit on its card with the phone set to larger text", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () =>
      document.documentElement.style.setProperty("-webkit-text-size-adjust", "150%", "important"),
    );
  });
  await page.goto("/");

  const card = page.locator("[data-wall] > a").first();

  await expect(card).toBeVisible();
  // As long as a title gets: three lines, then cut with an ellipsis.
  await card.locator(".episode-words > :first-child").evaluate((title) => {
    title.textContent = "Taylor and Woody on hunting, history and everything else ".repeat(3);
  });
  await expect
    .poll(async () =>
      card.evaluate((element) => {
        const facts = element.querySelector(".episode-words > :last-child")?.getBoundingClientRect();
        const next = element.parentElement?.children[2]?.getBoundingClientRect();

        return {
          larger: (facts?.height ?? 0) > 20,
          fits: (facts?.bottom ?? Infinity) <= element.getBoundingClientRect().bottom,
          clear: element.getBoundingClientRect().bottom <= (next?.top ?? 0),
        };
      }),
    )
    .toEqual({ larger: true, fits: true, clear: true });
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

// The bar's height was calculated for the wide layout, but the list is narrower
// here.
test("the years stay whole under the video, and the logo is easy to tap", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("group", { name: "Jump to a year" }).getByRole("button").nth(1).tap();
  await page.waitForTimeout(700);

  const video = await page.locator(".stage-video").boundingBox();
  const years = await page.locator(".year-bar").boundingBox();

  expect(Math.abs((years?.y ?? 0) - ((video?.y ?? 0) + (video?.height ?? 0)))).toBeLessThan(1);

  const logo = await page.getByRole("link", { name: "PKA Index home" }).boundingBox();

  expect(Math.min(logo?.width ?? 0, logo?.height ?? 0)).toBeGreaterThanOrEqual(44);
});

test("showing every moment leaves the playing one where it is", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?timestamp=${timestampOf(20)}`);

  const playing = page.locator("aside [data-active]");
  const more = page.getByRole("button", { name: "Show every moment" });

  await expect(playing).toContainText(clock(20));
  await more.evaluate((element) => element.scrollIntoView({ block: "center" }));

  const before = await playing.boundingBox();

  await more.tap();
  await expect(page.locator("aside button[data-index='0']")).toBeVisible();

  const after = await playing.boundingBox();

  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 999))).toBeLessThan(2);
});

test("turned on its side and back, the list stays at what was looked at", async ({ page }) => {
  await page.goto("/");

  const card = page.locator("a[href='/watch/12']").first();
  const inSight = async () => {
    await expect(card).toBeInViewport({ ratio: 0.5 });
  };

  await expect(card).toBeAttached();
  await card.evaluate((element) => element.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 844, height: 390 });
  await inSight();
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: 844 });
  await inSight();
});

test("a result picked half off the bottom of the screen comes into view", async ({ page }) => {
  await page.goto("/watch/1?q=taylor");

  const hit = page.locator("[data-hit]").nth(9);

  await expect(hit).toBeVisible();
  await hit.evaluate((element) => {
    const list = element.closest(".panel-scroll");

    list?.scrollBy(0, element.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom - 20);
  });
  await hit.tap();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");
  await page.waitForTimeout(300);

  const picked = await page.locator("[data-hit][data-active]").boundingBox();

  expect((picked?.y ?? 9999) + (picked?.height ?? 0)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerHeight),
  );
});

test("scrubbing brings the moment playing into view, and playing on leaves a reader be", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}?timestamp=${timestampOf(3)}`);
  await page.getByRole("button", { name: "Show every moment" }).tap();
  await page.locator("aside button[data-index='3']").tap();
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: timestampOf(3) });

  const scrubTo = async (index: number) => {
    // Repeated until the player has settled on the tap and lets it stand.
    await expect
      .poll(async () => {
        await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(index));

        return page.locator("aside [data-active]").textContent();
      })
      .toContain(clock(index));
    await page.waitForTimeout(1100);
  };
  const clear = async () =>
    page.locator("aside [data-active]").evaluate((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      const video = document.querySelector(".stage-video")?.getBoundingClientRect().bottom ?? 0;

      return top >= video && bottom <= window.innerHeight;
    });

  await scrubTo(30);
  expect(await clear()).toBe(true);
  await scrubTo(5);
  expect(await clear()).toBe(true);

  // Scroll past the list just as the next moment starts.
  const card = page.locator("aside");

  await card.evaluate((element) => element.scrollBy(0, 1200));

  const at = await card.evaluate((element) => element.scrollTop);

  expect(at).toBeGreaterThan(1000);
  await scrubTo(6);
  expect(await card.evaluate((element) => element.scrollTop)).toBe(at);
});

test("far down a long list, turning it on its side and back stays there", async ({ page }) => {
  await serveEpisodes(page, 600);
  await page.goto("/");
  await expectListed(page, 600);
  await page.locator(".panel-browse").evaluate((list) => list.scrollTo(0, 24_000));
  await page.waitForTimeout(400);

  const inSight = async () =>
    page.locator("[data-wall] > a").evaluateAll((cards) =>
      cards
        .filter((card) => {
          const { top, bottom } = card.getBoundingClientRect();

          return top >= 0 && bottom <= innerHeight + 40 && top < innerHeight;
        })
        .map((card) => Number(card.getAttribute("href")?.split("/").at(-1))),
    );
  const [before = 0] = await inSight();

  for (const viewport of [
    { width: 844, height: 390 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(async () => {
        const now = await inSight();

        return now.some((each) => Math.abs(each - before) <= 4);
      })
      .toBe(true);
    await page.waitForTimeout(300);
  }
});
