/**
 * Where a year's cards go. Every row has the same height, so this is known
 * before any card exists (.episode-wall).
 */
export const measureWall = (wall: HTMLElement, count: number) => {
  const style = getComputedStyle(wall);
  const columns = Math.max(1, Number(style.getPropertyValue("--cols")));
  const rows = Math.ceil(count / columns);
  const { top, height } = wall.getBoundingClientRect();
  const gap = Number.parseFloat(style.columnGap) || 0;

  return { top, columns, rows, step: (height + gap) / Math.max(1, rows) };
};

/**
 * Returns a function that finds where a card belongs, even after the card
 * itself has been removed.
 */
export const placeInWall = (card: Element) => {
  const wall = card.closest<HTMLElement>("[data-wall]");

  if (!wall) {
    return null;
  }

  const count = Number(getComputedStyle(wall).getPropertyValue("--count"));
  const at = card.getBoundingClientRect().top;
  const { top, columns, step } = measureWall(wall, count);
  const index = Math.round((at - top) / step) * columns;

  return () => {
    const now = measureWall(wall, count);

    return now.top + Math.floor(index / now.columns) * now.step;
  };
};
