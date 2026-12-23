import type { Page } from "@playwright/test";

declare global {
  var framesSeen: number[] | undefined;
}

const GONE = -1;

/** How opaque the first `selector` is, frame by frame, while `act` and the second after it go on; -1 while it isn't there. */
export const opacityWhile = async (page: Page, selector: string, act: () => Promise<void>) => {
  await page.evaluate(
    ([wanted, gone]) => {
      const seen: number[] = [];
      const started = performance.now();
      const look = () => {
        const element = document.querySelector(wanted);

        seen.push(element ? Number(getComputedStyle(element).opacity) : gone);

        if (performance.now() - started < 1100) {
          requestAnimationFrame(look);
        }
      };

      globalThis.framesSeen = seen;
      look();
    },
    [selector, GONE] as const,
  );
  await act();
  await page.waitForTimeout(1200);

  return page.evaluate(() => globalThis.framesSeen ?? []);
};
