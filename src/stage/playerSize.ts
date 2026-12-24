export const sizeOf = (element: HTMLElement) => {
  const { width, height } = getComputedStyle(element);

  return { width: Number(width.replace("px", "")), height: Number(height.replace("px", "")) };
};

/** The player as large as its place, which it isn't by itself: see `morph` in useStageMotion. */
export const giveSize = ({ frame, player }: { frame: HTMLElement; player: HTMLElement }) => {
  const { width, height } = sizeOf(frame);

  player.style.width = `${width}px`;
  player.style.height = `${height}px`;
  player.style.transform = "";
};
