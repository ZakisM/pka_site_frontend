import { useLayoutEffect, useRef } from "react";
import { isStacked } from "@/lib/layout";
import { reducedMotion } from "@/lib/motion";

/**
 * The stage changing shape. The new layout applies at once, then its parts are
 * moved back to where they were and glide into place by transform alone, which
 * the graphics card does by itself. Animating widths instead laid out the page,
 * and resized YouTube's player, on every frame.
 */

const DURATION_MS = 480;
const EASING = "cubic-bezier(0.22, 0.9, 0.28, 1)";

interface Shape {
  videoWidth: number;
  barTop: number;
  panelWidth: number;
  panelHeight: number;
}

const partsOf = (stage: HTMLElement) => {
  const part = (name: string) => stage.querySelector<HTMLElement>(`.${name}`);
  const video = part("stage-video");
  const bar = part("stage-bar");
  const panel = part("stage-panel");
  const glass = part("panel-glass");
  const slide = part("panel-slide");

  return video && bar && panel && glass && slide ? { video, bar, panel, glass, slide } : null;
};

type Parts = NonNullable<ReturnType<typeof partsOf>>;

// Offsets, which ignore transforms: where things are laid out, mid-glide too.
const measure = ({ video, bar, panel }: Parts): Shape => ({
  videoWidth: video.offsetWidth,
  barTop: bar.offsetTop,
  panelWidth: panel.offsetWidth,
  panelHeight: panel.offsetHeight,
});

const between = (from: Shape, to: Shape, progress: number): Shape => {
  const mix = (key: keyof Shape) => from[key] + (to[key] - from[key]) * progress;

  return {
    videoWidth: mix("videoWidth"),
    barTop: mix("barTop"),
    panelWidth: mix("panelWidth"),
    panelHeight: mix("panelHeight"),
  };
};

const start = (element: HTMLElement, transform: string) =>
  element.animate([{ transform }, { transform: "none" }], { duration: DURATION_MS, easing: EASING });

const glide = ({ video, bar, glass, slide }: Parts, from: Shape, to: Shape) => [
  start(video, `scale(${from.videoWidth / to.videoWidth})`),
  start(bar, `translateY(${from.barTop - to.barTop}px)`),
  start(glass, `scale(${from.panelWidth / to.panelWidth}, ${from.panelHeight / to.panelHeight})`),
  // Its left edge stays with the glass's, so it never crosses the video.
  start(slide, `translateX(${to.panelWidth - from.panelWidth}px)`),
];

export const useStageMotion = (stageRef: React.RefObject<HTMLElement | null>, showing: string) => {
  const shapeRef = useRef<Shape | null>(null);
  const glideRef = useRef<{ from: Shape; animations: Animation[] } | null>(null);

  useLayoutEffect(() => {
    const parts = stageRef.current && partsOf(stageRef.current);

    if (!parts) {
      return;
    }

    const before = shapeRef.current;
    const running = glideRef.current;
    const after = measure(parts);
    // Changed again mid-glide: go on from wherever it has got to.
    const progress = running?.animations[0]?.effect?.getComputedTiming().progress ?? null;
    const from = before && running && progress !== null ? between(running.from, before, progress) : before;

    shapeRef.current = after;
    glideRef.current = null;

    for (const animation of running?.animations ?? []) {
      animation.cancel();
    }

    if (from && !isStacked() && !reducedMotion()) {
      glideRef.current = { from, animations: glide(parts, from, after) };
    }
    // `showing` is the trigger.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [stageRef, showing]);

  // A window resized since is where the next change starts from.
  useLayoutEffect(() => {
    const stage = stageRef.current;

    if (!stage) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const parts = partsOf(stage);

      shapeRef.current = parts && measure(parts);
    });

    observer.observe(stage);

    return () => observer.disconnect();
  }, [stageRef]);
};
