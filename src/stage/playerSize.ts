export const sizeOf = (element: HTMLElement) => {
  const { width, height } = getComputedStyle(element);

  return { width: Number.parseFloat(width), height: Number.parseFloat(height) };
};

/**
 * Sets the player to the size of its place on the stage. It never follows by
 * itself: see `morph` in useStageMotion.
 */
export const giveSize = ({ frame, player }: { frame: HTMLElement; player: HTMLElement }) => {
  const { width, height } = sizeOf(frame);

  player.style.width = `${width}px`;
  player.style.height = `${height}px`;
  player.style.transform = "";
};
