import { expect, openEpisodes, test } from "./fixtures";
import { TARGET } from "./archive";

const search = "/watch/20";

test("the results have their own way out, wide and beside the video", async ({ page }) => {
  await page.goto(search);
  await page.locator("[data-search-input]").fill("garage");

  const close = page.locator(".stage").getByRole("button", { name: "Close search" });

  await close.click();
  await expect(page).toHaveURL(search);
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "moments");

  await page.goto(`${search}?q=garage`);
  await page.locator("[data-hit]").first().click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");
  await close.click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "moments");
});

test("there is always something to go on to under the video", async ({ page }) => {
  await page.goto("/watch/30");

  const under = page.locator(".stage-related");

  await expect(under.getByRole("heading")).toHaveText("More episodes");
  await expect(under.getByRole("link")).toHaveCount(6);
  await expect(under.getByRole("link").first()).toHaveAttribute("href", "/watch/29");

  // A moment with one match, so the rest of the row is filled with other
  // episodes.
  await page.goto(`/watch/20?timestamp=6000`);
  await expect(under.getByRole("heading")).toHaveText("In other episodes");
  await expect(under.getByRole("link").first()).toContainText(TARGET.description);
  await expect(under.getByRole("link")).toHaveCount(6);
});

test("the scrollbar shows where the list is, and drags it", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);

  const thumb = page.locator(".scrollbar-browse .scrollbar-thumb");
  const list = page.getByRole("region", { name: "All episodes" });

  await expect(thumb).toBeVisible();
  await page.waitForTimeout(700);

  const before = await thumb.boundingBox();

  if (!before) {
    throw new Error("No scrollbar");
  }

  await page.mouse.move(before.x + 6, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 6, before.y + 120, { steps: 4 });
  await page.mouse.up();
  expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(150);

  const after = await thumb.boundingBox();

  expect(after?.y).toBeCloseTo(before.y + 100, -1);
});

// A still of the episode used to flash up between the black frame and the
// video.
test("only colours and light show before the video, and behind the player", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);

  const loader = page.locator(".player-loader");
  const host = page.locator(".player-host");
  const report = async (state: number) =>
    page.evaluate((value) => {
      if (globalThis.fakePlayer) {
        globalThis.fakePlayer.getPlayerState = () => value;
      }
    }, state);

  await expect(loader).toBeHidden();
  await report(3);
  await page.locator("a[href='/watch/29']").first().click();
  await expect(loader).toHaveCSS("opacity", "1");
  await expect(host).toHaveCSS("opacity", "0");
  await expect(loader).toHaveCSS("z-index", "-1");
  await expect(page.locator(".stage-frame img")).toHaveCount(0);
  // The old and new episodes' colours, one fading in over the other.
  await expect(page.locator(".stage-blur canvas")).toHaveCount(2);
  await report(1);
  await expect(host).toHaveCSS("opacity", "1");
  await expect(loader).toBeHidden();
});
