import { TARGET, clock, expect, playback, playingMoment, test, timestampOf } from "./fixtures";

// It jumped there in one frame, or so fast that it looked like it had.
for (const [how, index] of [
  ["the next moment", 13],
  ["a scrub to another part", 30],
] as const) {
  test(`the list glides to ${how}`, async ({ page }) => {
    await page.goto(`/watch/${TARGET.episode}`);
    await page.locator("aside [data-index='12']").click();
    // Off the list, which holds still under a mouse.
    await page.mouse.move(400, 300);
    await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(12), inView: true });
    await page.waitForTimeout(1000);

    const places = page.evaluate(
      async () =>
        new Promise<number[]>((resolve) => {
          const list = document.querySelector(".moments");
          const seen = new Set<number>();
          const until = performance.now() + 1800;
          const look = () => {
            seen.add(Math.round(list?.scrollTop ?? 0));

            if (performance.now() < until) {
              requestAnimationFrame(look);
            } else {
              resolve([...seen]);
            }
          };

          look();
        }),
    );

    await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(index));

    const seen = await places;

    expect(seen.length).toBeGreaterThan(12);
    await expect.poll(async () => playingMoment(page)).toEqual({ time: clock(index), inView: true });
  });
}

// It went dark at once, and could not be read until the white got there.
test("the words are dark only where the white is", async ({ page }) => {
  await page.goto(`/watch/${TARGET.episode}`);
  await page.locator("aside [data-index='12']").click();
  await page.mouse.move(400, 300);
  await page.waitForTimeout(1200);
  await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(13));

  const row = page.locator("aside [data-index='13']");

  await expect(row).toHaveAttribute("data-active", "true");
  await expect(row).toHaveCSS("color", "rgb(246, 246, 247)");

  // The dark copy never leaves the rows it is a copy of, mid-glide included.
  const drift = await page.locator(".moments").evaluate(
    async (list) =>
      new Promise<number>((resolve) => {
        const until = performance.now() + 700;
        let most = 0;
        const look = () => {
          const real = list.querySelector("[data-active]")?.getBoundingClientRect();
          const copy = list.querySelector("[data-current]")?.getBoundingClientRect();

          most = Math.max(most, Math.abs((real?.top ?? 0) - (copy?.top ?? 99)));

          if (performance.now() < until) {
            requestAnimationFrame(look);
          } else {
            resolve(most);
          }
        };

        look();
      }),
  );

  expect(drift).toBeLessThan(1);
});

// The list counted as only just there until the first change it saw.
test("the first scrub after opening an episode glides to its moment", async ({ page }) => {
  await page.goto("/watch/5");
  await page.getByRole("button", { name: "All episodes" }).click();
  await page.locator("a[href='/watch/29']").click();
  await expect(page).toHaveURL("/watch/29");
  await expect.poll(async () => playback(page)).toEqual({ state: 1, time: 0 });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    globalThis.noted = [];
    document.addEventListener("transitionrun", ({ target }) => {
      if (target instanceof Element && target.matches("aside .playing-pill")) {
        globalThis.noted?.push(1);
      }
    });
    globalThis.fakePlayer?.scrubTo(3600);
  });
  await expect(page.locator("aside [data-active]")).toContainText(clock(12));
  await expect.poll(async () => page.evaluate(() => globalThis.noted?.length ?? 0)).toBeGreaterThan(0);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`a list held by its scrollbar stays where it is held (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto(`/watch/${TARGET.episode}`);
    await page.locator("aside [data-index='2']").click();
    await expect.poll(async () => playback(page)).toEqual({ state: 1, time: timestampOf(2) });
    await page.waitForTimeout(1500);

    const thumb = await page.locator("aside .scrollbar-thumb").first().boundingBox();
    const at = async () => page.locator("aside .moments").evaluate((element) => Math.round(element.scrollTop));

    await page.mouse.move((thumb?.x ?? 0) + 6, (thumb?.y ?? 0) + 20);
    await page.mouse.down();
    await page.mouse.move((thumb?.x ?? 0) + 6, (thumb?.y ?? 0) + 120, { steps: 5 });

    const held = await at();

    expect(held).toBeGreaterThan(50);
    await page.evaluate((seconds) => globalThis.fakePlayer?.scrubTo(seconds), timestampOf(4));
    await expect(page.locator("aside [data-active]")).toContainText(clock(4));
    await page.waitForTimeout(900);
    expect(await at()).toBe(held);
    await page.mouse.up();
  });
}
