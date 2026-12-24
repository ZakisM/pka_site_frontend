import { expect, openEpisodes, test } from "./fixtures";

// Straight after a switch YouTube still says "playing", of the last video.
test("the player stays out of sight until it has the picked episode", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);
  await page.waitForTimeout(700);

  const host = page.locator(".player-host");

  await expect(host).toHaveCSS("opacity", "1");
  // Playing the last one, as it goes on saying for a moment after a switch.
  await page.evaluate(() => {
    if (globalThis.fakePlayer) {
      globalThis.fakePlayer.getPlayerState = () => 1;
    }
  });
  await page.locator("a[href='/watch/29']").first().click();
  await expect(host).toHaveCSS("opacity", "0");
  await page.waitForTimeout(500);
  await expect(host).toHaveCSS("opacity", "0");
  await page.evaluate(() => {
    if (globalThis.fakePlayer) {
      // Loading, and then really playing.
      globalThis.fakePlayer.getPlayerState = () => 3;
      setTimeout(() => {
        if (globalThis.fakePlayer) {
          globalThis.fakePlayer.getPlayerState = () => 1;
        }
      }, 400);
    }
  });
  await expect(host).toHaveCSS("opacity", "1");
});

// YouTube clears the last video to black the moment it is told to load another.
// A busy machine starts the fade late: it was cut off part-way, on a timer.
test("the last video has faded out before the player is given the next", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);
  await expect(page.locator(".player-host")).toHaveCSS("opacity", "1");
  await page.evaluate(() => {
    const player = globalThis.fakePlayer;

    if (player) {
      const load = player.loadVideoById.bind(player);

      player.loadVideoById = (id, seconds) => {
        const host = document.querySelector(".player-host");

        document.body.dataset.opacity = host ? getComputedStyle(host).opacity : "";
        load(id, seconds);
      };
    }
  });

  const devtools = await page.context().newCDPSession(page);

  await devtools.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.locator("a[href='/watch/29']").first().click();
  await expect(page.locator("body")).toHaveAttribute("data-opacity", "0");
});

// Resized frame by frame, the video stutters: YouTube can't draw itself that
// often. Only scaled, its controls shrink with it, and snap back at the end.
test("the video moves by transform alone, and the player is resized once", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);
  await page.waitForTimeout(900);
  await page.locator(".stage-player").evaluate((element) => {
    const sizes: number[] = [];

    globalThis.noted = sizes;
    new ResizeObserver(() => {
      sizes.push(element.clientWidth);
    }).observe(element);
  });

  const toggle = page.getByRole("button", { name: "All episodes" }).first();

  await toggle.click();
  await page.waitForTimeout(150);

  const moved = await page.evaluate(() =>
    document
      .getAnimations()
      .map(({ effect }) => effect)
      .filter((effect) => effect instanceof KeyframeEffect)
      .filter(({ pseudoElement }) => pseudoElement?.includes("(player)") === true)
      .flatMap((effect) => effect.getKeyframes().flatMap((frame) => Object.keys(frame)))
      .filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)),
  );

  expect(new Set(moved)).toEqual(new Set(["scale", "opacity"]));
  await page.waitForTimeout(700);
  // As it was when first observed, and then the one.
  expect(await page.evaluate(() => globalThis.noted)).toHaveLength(2);
  expect(await page.locator(".stage-player").boundingBox()).toEqual(await page.locator(".stage-frame").boundingBox());
});

test("clicking All episodes again and again ends with everything in place", async ({ page }) => {
  await page.goto("/watch/30");
  await openEpisodes(page);
  await page.waitForTimeout(900);

  const toggle = page.getByRole("button", { name: "All episodes" }).first();

  /* eslint-disable no-await-in-loop -- one click after another */
  for (let click = 0; click < 7; click += 1) {
    await toggle.click();
    await page.waitForTimeout(90);
  }
  /* eslint-enable no-await-in-loop */

  await page.waitForTimeout(900);
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "moments");
  expect(await page.locator(".stage-player").boundingBox()).toEqual(await page.locator(".stage-frame").boundingBox());
  expect(
    await page.evaluate(() => document.getAnimations().filter(({ playState }) => playState !== "finished").length),
  ).toBe(0);
});

test("beside a result, its episode's moments are a tab away", async ({ page }) => {
  await page.goto("/watch/5?q=kyle");

  const hits = page.locator("[data-hit]");
  const moments = page.getByRole("complementary", { name: "Moments" });
  const tab = (name: string) => page.getByRole("button", { name, exact: true });

  await expect(hits.first()).toBeVisible();
  await expect(tab("Now playing")).toHaveCount(0);
  await hits.nth(8).click();
  await expect(tab("Results")).toHaveAttribute("aria-pressed", "true");
  // Dark on the white row, where the usual yellow can't be read.
  await expect(page.locator("[data-hit][data-active] mark").first()).toHaveCSS("color", "rgb(180, 35, 24)");
  await page.waitForTimeout(600);

  const list = page.getByRole("region", { name: "Search", includeHidden: true });
  const at = await list.evaluate((element) => element.scrollTop);

  const title = page.getByRole("heading", { level: 1 });
  const titled = await title.boundingBox();

  await tab("Now playing").click();
  await expect(moments).toBeVisible();
  await expect(hits.first()).toBeHidden();
  expect(await title.boundingBox()).toEqual(titled);
  await expect(moments.locator("[data-active]")).toBeInViewport();
  await expect(page.locator(".stage")).toHaveAttribute("data-panel", "results");

  await tab("Results").click();
  await expect(hits.nth(8)).toBeVisible();
  expect(await list.evaluate((element) => element.scrollTop)).toBe(at);

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(tab("Results")).toHaveCount(0);
  await expect(moments).toBeVisible();
});

// A width can only be animated by the main thread, which is busy with the list
// just then: the pill would slide at its old size, and snap to the new one.
test("the pill slides by transform alone, and picking moves no button", async ({ page }) => {
  await page.goto("/watch/12");
  await openEpisodes(page);

  const group = page.getByRole("group", { name: "Show" });
  const buttons = group.getByRole("button");
  const places = async () =>
    buttons.evaluateAll((all) =>
      all.map((button) => {
        // In its row: the panel is still moving into place.
        const row = button.parentElement?.getBoundingClientRect().x ?? 0;
        const { x, width } = button.getBoundingClientRect();

        return [Math.round((x - row) * 10), Math.round(width * 10)];
      }),
    );
  const placed = await places();
  const animated = await buttons.nth(2).evaluate(async (button: HTMLElement) => {
    button.click();
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    return document
      .getAnimations()
      .filter(({ effect }) => {
        const target = effect instanceof KeyframeEffect ? effect.target : null;

        return target !== null && target.closest("fieldset") !== null && target.closest("button") === null;
      })
      .map((animation) => (animation instanceof CSSTransition ? animation.transitionProperty : ""));
  });

  expect(new Set(animated)).toEqual(new Set(["transform"]));
  expect(await places()).toEqual(placed);

  // Once there, it is exactly behind the button.
  await expect
    .poll(async () =>
      group.evaluate((element) => {
        const start = element.querySelector(".pill-start")?.getBoundingClientRect();
        const end = element.querySelector(".pill-end")?.getBoundingClientRect();
        const picked = element.querySelector("[aria-pressed='true']")?.getBoundingClientRect();

        return start && end && picked
          ? [Math.abs(start.left - picked.left) < 1, Math.abs(end.right - picked.right) < 1]
          : [];
      }),
    )
    .toEqual([true, true]);
});
