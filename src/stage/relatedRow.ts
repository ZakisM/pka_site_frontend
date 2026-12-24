/**
 * What is under the video, "In other episodes", as the stage changes shape. It
 * goes with the title above it, fading out for a panel that needs its place and
 * back in after one. It stays on the page meanwhile (`data-away`), out of sight.
 */

const rowOf = (stage: HTMLElement) => stage.querySelector<HTMLElement>(".stage-related");

/** Out of sight for good, once it has gone. */
export const settleRelated = (stage: HTMLElement) => {
  delete rowOf(stage)?.dataset.leaving;
};

/** How far under the title bar's top the row is, while it is there. */
export const relatedGap = (stage: HTMLElement, barTop: number) => {
  const row = rowOf(stage);

  return row && row.dataset.away === undefined ? row.offsetTop - barTop : null;
};

/** How much of it shows at this moment, or did before the change (`wasThere`) if nothing is moving. */
export const relatedShown = (stage: HTMLElement, moving: boolean, wasThere: boolean) => {
  const row = rowOf(stage);

  if (!row) {
    return 0;
  }

  if (moving) {
    return Number(getComputedStyle(row).opacity);
  }

  return wasThere ? 1 : 0;
};

interface Move {
  shown: number;
  gap: number | null;
  fromTop: number;
  toTop: number;
  timing: { duration: number; easing: string };
}

export const moveRelated = (stage: HTMLElement, { shown, gap, fromTop, toTop, timing }: Move): Animation[] => {
  const row = rowOf(stage);
  const { duration } = timing;

  if (!row || fromTop === toTop) {
    return [];
  }

  if (row.dataset.away === undefined) {
    return [
      row.animate([{ transform: `translateY(${fromTop - toTop}px)` }, { transform: "none" }], timing),
      row.animate([{ opacity: shown }, { opacity: shown, offset: 0.3 }, { opacity: 1 }], { duration }),
    ];
  }

  if (gap === null) {
    return [];
  }

  // Out of the page's flow by now, at the top of the stage.
  const at = (top: number) => ({ transform: `translateY(${top + gap}px)` });

  row.dataset.leaving = "";

  return [
    row.animate([at(fromTop), at(toTop)], timing),
    row.animate([{ opacity: shown }, { opacity: 0, offset: 0.2 }, { opacity: 0 }], { duration }),
  ];
};
