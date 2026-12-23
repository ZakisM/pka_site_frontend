import { expect, searchBox, test } from "./fixtures";
import type { Page } from "@playwright/test";

declare global {
  var clashes: Set<string> | undefined;
}

/** Notes every element animated both from CSS and from a script. */
const watchForClashes = async (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>();
    const look = () => {
      const styled = new Set<Element>();
      const scripted = new Set<Element>();

      for (const animation of document.getAnimations()) {
        const { effect } = animation;

        if (effect instanceof KeyframeEffect && effect.target && (effect.pseudoElement ?? "") === "") {
          const fromCss = animation instanceof CSSTransition || animation instanceof CSSAnimation;

          (fromCss ? styled : scripted).add(effect.target);
        }
      }

      for (const element of scripted) {
        if (styled.has(element)) {
          found.add(element.className);
        }
      }

      requestAnimationFrame(look);
    };

    globalThis.clashes = found;
    look();
  });

// Safari runs one or the other: a CSS fade on the same element froze the
// panel's own movement, which left it blank until the end.
test("nothing in the stage is animated from CSS and from a script at once", async ({ page }) => {
  const all = page.getByRole("button", { name: "All episodes" }).first();
  const settled = async () => page.waitForTimeout(800);

  await page.goto("/watch/12");
  await expect(page.locator("aside [data-index='0']")).toBeVisible();
  await settled();
  await watchForClashes(page);

  await all.click();
  await settled();
  await all.click();
  await settled();
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();
  await settled();
  await all.click();
  await settled();
  await all.click();
  await settled();
  await searchBox(page).click();
  await settled();
  await page.locator("[data-hit]").first().click();
  await settled();
  await page.getByRole("button", { name: "Now playing", exact: true }).click();
  await settled();
  await page.getByRole("button", { name: "Results", exact: true }).click();
  await settled();
  await page.getByRole("button", { name: "Close search" }).click();
  await settled();
  await all.click();
  await settled();
  await page.getByRole("region", { name: "All episodes" }).locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await settled();

  expect(await page.evaluate(() => [...(globalThis.clashes ?? [])])).toEqual([]);
});

// Safari drew results left out of its work as nothing while the panel changed
// width, those in sight included.
test("only results well out of sight are left out of the browser's work", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("kyle");
  await expect(page.locator("[data-hit]").first()).toBeVisible();

  const panel = page.getByRole("region", { name: "Search" });
  const groups = async () =>
    panel.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      const all = [...element.querySelectorAll<HTMLElement>(".result-group")];
      const inSight = all.filter((group) => {
        const box = group.getBoundingClientRect();

        return box.bottom > top - 200 && box.top < bottom + 200;
      });

      return {
        near: inSight.filter((group) => group.dataset.far !== undefined).length,
        far: all.some((group) => getComputedStyle(group).contentVisibility === "auto"),
      };
    });

  await expect.poll(groups).toEqual({ near: 0, far: true });
  await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect.poll(groups).toEqual({ near: 0, far: true });
});

// Safari drew the white pill, a layer of its own, over the words of the button
// it is behind: a blank white button.
test("the button a white pill is behind is a layer over it", async ({ page }) => {
  await page.goto("/");

  const years = page.getByRole("group", { name: "Jump to a year" });

  await expect(years.locator("[aria-pressed='true']")).toHaveCSS("will-change", "transform");
  await expect(years.locator("[aria-pressed='false']").first()).toHaveCSS("will-change", "auto");
});
