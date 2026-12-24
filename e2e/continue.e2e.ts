import { continueCards, expect, playback, searchBox, seed, test, videoIdOf } from "./fixtures";

// Coming back: what was being watched, and the way home to it.

test("home opens on what to continue watching, most recent first", async ({ page }) => {
  // Finished, and barely started: neither is something to continue.
  await seed(page, { watched: { 12: 600, 20: 9000, 27: 11_990, 5: 10 } });
  await page.goto("/");

  const cards = continueCards(page);

  await expect(cards).toHaveCount(2);
  // Seeded by number, as object keys are: 5, 12, 20, 27.
  await expect(cards.nth(0)).toHaveAttribute("href", "/watch/12");
  await expect(cards.nth(1)).toHaveAttribute("href", "/watch/20");
  await expect(cards.nth(1)).toContainText("50m left");

  // Closed, it leaves that episode.
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/watch/5");
  await expect(cards).toHaveCount(0);
});

test("an episode only cued up isn't marked as playing", async ({ page }) => {
  await seed(page, { watched: { 12: 600 } });
  await page.goto("/");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 600 });
  await page.waitForTimeout(600);

  const playing = page.locator("[data-playing]");

  await expect(playing).toHaveCount(0);
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(600));
  await expect(playing.first()).toHaveAttribute("href", "/watch/12");
});

test("the logo goes home from anywhere, home included", async ({ page }) => {
  await seed(page, { watched: { 12: 600 } });
  await page.goto("/");

  const logo = page.getByRole("link", { name: "PKA Index home" });
  const list = page.getByRole("region", { name: "All episodes" });
  const cards = continueCards(page);

  // Filtered and scrolled.
  await page.getByRole("button", { name: "Not watched" }).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await list.evaluate((element) => element.scrollTo(0, 600));
  await logo.click();
  await expect(cards).toHaveCount(1);
  await expect.poll(async () => list.evaluate((element) => element.scrollTop)).toBe(0);

  // The list closed.
  await page.keyboard.press("Escape");
  await expect(cards).toHaveCount(0);
  await logo.click();
  await expect(cards).toHaveCount(1);

  // Searching: the box is emptied too.
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await logo.click();
  await expect(page).toHaveURL("/");
  await expect(searchBox(page)).toHaveValue("");
  await expect(cards).toHaveCount(1);
});

test("a finished episode starts over, and stays watched until it plays", async ({ page }) => {
  await seed(page, { watched: { 12: 11_990 } });
  await page.goto("/watch/12");
  await expect.poll(async () => playback(page)).toEqual({ state: 5, time: 0 });

  const saved = async () => page.evaluate((id) => localStorage.getItem(id), videoIdOf(12));

  expect(await saved()).toBe("11990");
  await page.evaluate(() => globalThis.fakePlayer?.scrubTo(0));
  await expect.poll(saved).toBe("0");
});

test("home's address is bare, whatever the logo is pressed on", async ({ page }) => {
  const list = page.getByRole("region", { name: "All episodes" });
  const logo = page.getByRole("link", { name: "PKA Index home" });

  // As older links have it.
  await page.goto("/?browse=true");
  await expect(page).toHaveURL("/");
  await expect(list).toBeVisible();

  for (const from of ["/watch/12", "/watch/12?browse=true", "/watch/12?q=kyle", "/?q=kyle", "/about"]) {
    // eslint-disable-next-line no-await-in-loop -- one page after another
    await test.step(from, async () => {
      await page.goto(from);
      await logo.click();
      await expect(page).toHaveURL("/");
      await expect(list).toBeVisible();
    });
  }

  // Without its list, home is the episode's own page.
  await page.getByRole("button", { name: "All episodes" }).first().click();
  await expect(page).toHaveURL("/watch/12");
  await expect(list).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(list).toBeVisible();
});
