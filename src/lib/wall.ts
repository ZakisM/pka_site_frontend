/** Where a year's cards are. Every row is as tall, and known before any is there (.episode-wall). */
export const measureWall = (wall: HTMLElement, count: number) => {
  const style = getComputedStyle(wall);
  const columns = Math.max(1, Number(style.getPropertyValue("--cols")));
  const rows = Math.ceil(count / columns);
  const { top, height } = wall.getBoundingClientRect();
  const gap = Number(style.columnGap.replace("px", "")) || 0;

  return { top, columns, rows, step: (height + gap) / Math.max(1, rows) };
};

/** Where a card is in its wall, still to be found once the card itself has gone. */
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
