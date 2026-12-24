import { expect, openEpisodes, test } from "./fixtures";
import type { Page } from "@playwright/test";

// Safari before 17.4 and Firefox 115 don't have these. The app used one of
// them, and every page crashed a few seconds after opening.
test("a browser from a few years ago lists the episodes", async ({ page }) => {
  await page.addInitScript(() => {
    for (const [owner, name] of [
      [Map, "groupBy"],
      [Object, "groupBy"],
      [Promise, "withResolvers"],
      [Set.prototype, "union"],
    ] as const) {
      Reflect.deleteProperty(owner, name);
    }
  });
  await page.goto("/watch/30");
  await openEpisodes(page);
  await expect(page.locator(".episode-card").first()).toBeVisible();
  await expect(page.locator(".player-host")).toBeAttached();
});

const hold = async (page: Page) =>
  page.addInitScript(() => {
    globalThis.playerHeld = true;
  });
const letGo = async (page: Page) =>
  page.evaluate(() => {
    globalThis.playerHeld = false;
  });

test("a player that never arrives says so, and Try again brings it", async ({ page }) => {
  await page.clock.install();
  await hold(page);
  await page.goto("/watch/30");
  await expect(page.locator("[data-fake-player]")).toBeAttached();
  await page.clock.runFor(21_000);

  const again = page.getByRole("button", { name: "Try again" });

  await expect(again).toBeVisible();
  await letGo(page);
  await again.click();
  await page.clock.runFor(6000);
  await expect(again).toHaveCount(0);
  await expect(page.locator(".player-host")).toHaveAttribute("data-revealed");
  await expect(page.locator(".player-host [data-fake-player]")).toHaveCount(1);
});

test("a player lost with the connection comes when it is back", async ({ page }) => {
  await hold(page);
  await page.goto("/watch/30");
  await expect(page.locator("[data-fake-player]")).toBeAttached();
  await letGo(page);
  await page.evaluate(() => globalThis.dispatchEvent(new Event("online")));
  await expect(page.locator(".player-host")).toHaveCSS("opacity", "1");
});
