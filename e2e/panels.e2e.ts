import { SOURCE, TARGET, clock, expect, playback, playingMoment, searchBox, test } from "./fixtures";

// The panels beside the video: moments, search and every episode.

const PLAYING = 1;

test("/ opens an empty search that says what can be found", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await expect(page.locator("aside [data-index='5']")).toBeVisible();
  await page.keyboard.press("/");
  await expect(searchBox(page)).toBeFocused();
  await expect(searchBox(page)).toHaveValue("");
  await expect(page.getByText("Find an episode,")).toBeVisible();

  await page.getByRole("button", { name: "Bears" }).click();
  await expect(searchBox(page)).toHaveValue("Bears");
  await expect(page.locator("p", { hasText: "Nothing matches “Bears”." })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(`/watch/${TARGET.episode}`);
  await expect(page.locator("aside [data-index='5']")).toBeVisible();
});

test("searching from the episode list, closing the results returns to it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "All episodes" }).click();

  const list = page.getByRole("region", { name: "All episodes" });

  await expect(list).toBeVisible();
  await searchBox(page).fill("hellraiser");
  await expect(page.locator("[data-hit]")).toHaveCount(2);
  await expect(list).toHaveCount(0);
  await searchBox(page).press("Escape");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL("/");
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
  // Beside it, not over it: whatever is in the middle and at the edges of the
  // player is the player.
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
      const pill = aside.querySelector(".pill")?.getBoundingClientRect();

      return row && pill ? Math.round(Math.abs(row.top - pill.top) + Math.abs(row.height - pill.height)) : -1;
    });

  await page.locator("aside [data-index='5']").click();
  await expect.poll(offBy).toBe(0);
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(6), inView: true });
  await expect.poll(offBy).toBe(0);

  // The panel changes width, and rows with it.
  await page.keyboard.press("/");
  await expect(page.getByText("Find an episode,")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(offBy).toBe(0);
});
