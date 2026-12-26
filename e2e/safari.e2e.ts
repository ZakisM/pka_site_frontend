import { expect, searchBox, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { searchPage } from "./archive";

declare global {
  var clashes: Set<string> | undefined;
}

/** Records every element that CSS and a script animate at the same time. */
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

// Safari runs only one of the two. A CSS fade on the panel stopped its scripted
// animation, and it stayed blank until the end.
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

// Safari draws elements with `content-visibility` as blank while the panel
// changes width, even those in sight.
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

// Safari drew the white pill over the text of the button it sits behind,
// leaving a blank white button.
test("the button a white pill is behind is a layer over it", async ({ page }) => {
  await page.goto("/");

  const years = page.getByRole("group", { name: "Jump to a year" });

  await expect(years.locator("[aria-pressed='true']")).toHaveCSS("will-change", "transform");
  await expect(years.locator("[aria-pressed='false']").first()).toHaveCSS("will-change", "auto");
});

// A skipped episode stands in at the height it had in the wider panel.
// Scrolling back up, each took its real height and pushed the list.
test("the results hold still on the way back up beside the video", async ({ page }) => {
  // Long enough to wrap onto more lines beside the video.
  await page.route("**/api/v1/search?*", async (route) => {
    const at = Number(new URL(route.request().url()).searchParams.get("page") ?? 0);
    const found = searchPage("taylor", "newest", at);

    for (const hit of found.groups.flatMap(({ hits }) => hits)) {
      hit.description += ", which goes on for longer than fits on a line of the narrower panel";
    }

    await route.fulfill({ json: { code: 200, data: found } });
  });
  await page.goto("/");
  await searchBox(page).fill("taylor");
  await expect(page.locator("[data-hit]").first()).toBeVisible();

  const panel = page.getByRole("region", { name: "Search" });
  const groups = panel.locator(".result-group");

  // Turn off the browser's own correction, which Safari doesn't have.
  await panel.evaluate((element) => {
    element.style.setProperty("overflow-anchor", "none");
  });
  await expect
    .poll(async () => {
      await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));

      return groups.count();
    })
    .toBe(30);
  await page.waitForTimeout(600);
  await groups.last().locator("[data-hit]").first().click();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");
  await page.waitForTimeout(900);

  const moved = await panel.evaluate(async (element) => {
    const { top } = element.getBoundingClientRect();
    const steps: number[] = [];

    for (let step = 0; step < 25; step += 1) {
      const seen = [...element.querySelectorAll("[data-hit]")].find(
        (hit) => hit.getBoundingClientRect().top > top + 300,
      );
      const before = seen?.getBoundingClientRect().top ?? 0;

      element.scrollTop -= 200;
      await new Promise((resolve) => {
        setTimeout(resolve, 80);
      });
      steps.push(Math.round((seen?.getBoundingClientRect().top ?? 0) - before));
    }

    return steps;
  });

  expect(moved.filter((by) => Math.abs(by - 200) > 2)).toEqual([]);
});

test("turned to stand under the video, results far down the page are left out", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto("/?q=taylor");

  const groups = page.locator(".result-group");
  const scrollTo = async (end: "top" | "bottom") =>
    page.locator(".panel-scroll", { has: groups.first() }).evaluate((list, to) => {
      list.scrollTop = to === "top" ? 0 : list.scrollHeight;
    }, end);

  await expect(groups).toHaveCount(12);
  await page.waitForTimeout(600);
  await page.setViewportSize({ width: 800, height: 1100 });
  await scrollTo("bottom");
  await expect(groups).not.toHaveCount(12);
  await scrollTo("top");
  await expect(groups.last()).toHaveAttribute("data-far");
  await expect(groups.first()).not.toHaveAttribute("data-far");
  await scrollTo("bottom");
  await expect(groups.first()).toHaveAttribute("data-far");
});
