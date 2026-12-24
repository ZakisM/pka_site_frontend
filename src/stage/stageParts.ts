/** The elements of the stage that move as it changes shape. Null until all of them exist. */
export const partsOf = (stage: HTMLElement) => {
  const part = (name: string) => stage.querySelector<HTMLElement>(`.${name}`);
  const video = part("stage-video");
  const frame = part("stage-frame");
  const bar = part("stage-bar");
  const panel = part("stage-panel");
  const glass = part("panel-glass");
  const clip = part("panel-clip");
  const slide = part("panel-slide");
  const player = part("stage-player");
  const shadow = part("stage-shadow");

  return video && frame && bar && panel && glass && clip && slide && player && shadow
    ? { stage, video, frame, bar, panel, glass, clip, slide, player, shadow }
    : null;
};

export type Parts = NonNullable<ReturnType<typeof partsOf>>;
