/**
 * The row under the video, "In other episodes", as the stage changes shape. It
 * fades out with the title when a wide panel needs the room, and back in
 * afterwards. In between it stays mounted but hidden (`data-away`).
 */

const rowOf = (stage: HTMLElement) => stage.querySelector<HTMLElement>(".stage-related");

/** Hides the row once it has faded out. */
export const settleRelated = (stage: HTMLElement) => {
  delete rowOf(stage)?.dataset.leaving;
};

/** How far below the title bar's top the row is, while it is shown. */
export const relatedGap = (stage: HTMLElement, barTop: number) => {
  const row = rowOf(stage);

  return row && row.dataset.away === undefined ? row.offsetTop - barTop : null;
};

/**
 * The row's current opacity. With nothing moving, that is whether it was shown
 * before the change (`wasThere`).
 */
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

  // The row is already out of the page's flow, positioned at the top of the
  // stage.
  const at = (top: number) => ({ transform: `translateY(${top + gap}px)` });

  row.dataset.leaving = "";

  return [
    row.animate([at(fromTop), at(toTop)], timing),
    row.animate([{ opacity: shown }, { opacity: 0, offset: 0.2 }, { opacity: 0 }], { duration }),
  ];
};
