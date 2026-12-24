import type { Page } from "@playwright/test";

const GONE = -1;

interface Sampling<Value, Of> {
  // Runs in the page, so it can use nothing from outside but `of`.
  read: (of: Of) => Value;
  of: Of;
  during: () => Promise<unknown>;
  // How long to go on for once `during` is over.
  afterMs?: number;
}

/** What `read` returns on every frame, from just before `during` until a while after it. */
export const everyFrame = async <Value, Of>(page: Page, { read, of, during, afterMs = 1200 }: Sampling<Value, Of>) => {
  const reader = await page.evaluateHandle<(argument: unknown) => Value>(`(${read.toString()})`);
  const sampler = await page.evaluateHandle(
    ({ readNow, argument }) => {
      const sampling = { on: true, values: [readNow(argument)] };
      const look = () => {
        if (sampling.on) {
          sampling.values.push(readNow(argument));
          requestAnimationFrame(look);
        }
      };

      requestAnimationFrame(look);

      return sampling;
    },
    { readNow: reader, argument: of },
  );

  await during();
  await page.waitForTimeout(afterMs);

  return sampler.evaluate((sampling) => {
    sampling.on = false;

    return sampling.values;
  });
};

/** The opacity of the first `selector` on every frame. -1 while it doesn't exist. */
export const opacityWhile = async (page: Page, selector: string, during: () => Promise<unknown>) =>
  everyFrame(page, {
    read: ({ wanted, gone }) => {
      const element = document.querySelector(wanted);

      return element ? Number(getComputedStyle(element).opacity) : gone;
    },
    of: { wanted: selector, gone: GONE },
    during,
  });

/** Whether something was seen part-way between hidden and shown. */
export const fades = (opacities: number[]) => opacities.some((opacity) => opacity > 0.05 && opacity < 0.95);

/** Whether something only ever got fainter. */
export const onlyFades = (opacities: number[]) =>
  opacities.every((opacity, frame) => frame === 0 || opacity <= (opacities[frame - 1] ?? 1) + 0.01);
