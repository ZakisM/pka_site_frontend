import { AT_ONCE, heldBy, keepLeaving, settlePanel, shownLayer, swapLayers, swapPanel } from "./panelSwap";
import { giveSize, sizeOf } from "./playerSize";
import { moveRelated, relatedGap, relatedShown, settleRelated } from "./relatedRow";
import { settleBar, swapBar, timelinePlace } from "./barSwap";
import { useLayoutEffect, useRef } from "react";
import type { Held } from "./panelSwap";
import type { Parts } from "./stageParts";
import type { TimelinePlace } from "./barSwap";
import { isStacked } from "@/lib/layout";
import { partsOf } from "./stageParts";
import { reducedMotion } from "@/lib/motion";

/**
 * The stage changing shape. The new layout applies at once, then its parts are
 * moved back to where they were and glide into place by transform alone, which
 * the graphics card does by itself. Animating widths instead laid out the page
 * on every frame. Only the player, which nothing else depends on, does that.
 */

// As in styles.css (::view-transition-group).
const DURATION_MS = 480;
const TIMING = { duration: DURATION_MS, easing: "cubic-bezier(0.22, 0.9, 0.28, 1)" };

interface Shape {
  videoWidth: number;
  barTop: number;
  panelWidth: number;
  panelHeight: number;
  held: Held;
  relatedGap: number | null;
  timeline: TimelinePlace | null;
}

// Offsets, which ignore transforms: where things are laid out, mid-glide too.
const measure = ({ stage, video, bar, panel, slide }: Parts): Shape => ({
  videoWidth: video.offsetWidth,
  barTop: bar.offsetTop,
  panelWidth: panel.offsetWidth,
  panelHeight: panel.offsetHeight,
  held: heldBy(slide),
  relatedGap: relatedGap(stage, bar.offsetTop),
  timeline: timelinePlace(bar),
});

const between = (from: Shape, to: Shape, progress: number): Shape => {
  const mix = (key: Exclude<keyof Shape, "held" | "relatedGap" | "timeline">) =>
    from[key] + (to[key] - from[key]) * progress;

  return {
    videoWidth: mix("videoWidth"),
    barTop: mix("barTop"),
    panelWidth: mix("panelWidth"),
    panelHeight: mix("panelHeight"),
    held: to.held,
    relatedGap: to.relatedGap ?? from.relatedGap,
    timeline: to.timeline ?? from.timeline,
  };
};

const start = (element: HTMLElement, transform: string) =>
  element.animate([{ transform }, { transform: "none" }], TIMING);

interface Change {
  from: Shape;
  to: Shape;
  shown: { leaving: number; entering: number; related: number };
}

const glide = ({ stage, bar, glass, clip, shadow }: Parts, { from, to, shown }: Change) => [
  start(glass, `scale(${from.panelWidth / to.panelWidth}, ${from.panelHeight / to.panelHeight})`),
  start(shadow, `scale(${from.videoWidth / to.videoWidth})`),
  start(bar, `translateY(${from.barTop - to.barTop}px)`),
  ...swapBar(bar, { from: from.videoWidth, to: to.videoWidth, place: from.timeline, duration: DURATION_MS }),
  ...swapPanel({
    clip,
    leaving: from.held.layer,
    entering: to.held.layer,
    shown,
    fromWidth: from.panelWidth,
    toWidth: to.panelWidth,
    timing: TIMING,
  }),
  ...moveRelated(stage, {
    shown: shown.related,
    gap: from.relatedGap,
    fromTop: from.barTop,
    toTop: to.barTop,
    timing: TIMING,
  }),
];

const settle = ({ stage, bar, clip }: Parts) => {
  settleBar(bar);
  settlePanel(clip);
  settleRelated(stage);
};

/**
 * The player going from `width` to the size of its place, as a view transition:
 * a picture of it at the old size turns into the live one at the new size while
 * the graphics card moves both. YouTube takes a while to draw itself at a new
 * size. This way it does so once, behind the picture, and its controls neither
 * shrink with the video nor snap back at the end.
 *
 * The movement is in styles.css (::view-transition-group). Never animate those
 * pseudo-elements from here: Chrome 159 crashes the tab.
 */
const morph = async (parts: Parts, width: number, isCurrent: () => boolean) => {
  const { player } = parts;

  // As it looks now, which may be half-way through the last one.
  player.style.transform = `scale(${width / sizeOf(player).width})`;

  if (!("startViewTransition" in document)) {
    giveSize(parts);
    start(player, `scale(${width / sizeOf(player).width})`);

    return;
  }

  const root = document.documentElement;
  const { ready } = document.startViewTransition(() => {
    if (!isCurrent()) {
      return;
    }

    giveSize(parts);

    const { left, top } = player.getBoundingClientRect();

    const scale = width / sizeOf(player).width;

    root.style.setProperty("--player-at", `${left}px ${top}px`);
    root.style.setProperty("--player-from", String(scale));
  });

  // Turned down, or another has begun: it has its size either way.
  await Promise.allSettled([ready]);
};

interface Glide {
  from: Shape;
  animations: Animation[];
  moving: Set<unknown>;
}

/** Stops the change going on, if one is: how far it had got, and how much of each part showed. */
const interrupt = (parts: Parts, running: Glide | null, before: Shape | null) => {
  const showing = (layer: HTMLElement | null | undefined, otherwise: number) =>
    layer && running?.moving.has(layer) === true ? Number(getComputedStyle(layer).opacity) : otherwise;
  const progress = running?.animations[0]?.effect?.getComputedTiming().progress ?? null;
  const shown = {
    leaving: showing(before?.held.layer, 1),
    entering: showing(shownLayer(parts.slide), 0),
    related: relatedShown(parts.stage, running !== null, (before?.relatedGap ?? null) !== null),
  };

  for (const animation of running?.animations ?? []) {
    animation.cancel();
  }

  settle(parts);

  return { progress, shown };
};

/** `held` says which of the panel's contents show, where that changes without the shape doing so. */
export const useStageMotion = (stageRef: React.RefObject<HTMLElement | null>, shape: string, held: string) => {
  const shapeRef = useRef<Shape | null>(null);
  const glideRef = useRef<Glide | null>(null);

  useLayoutEffect(() => {
    const parts = stageRef.current && partsOf(stageRef.current);

    if (!parts) {
      return;
    }

    const before = shapeRef.current;
    const running = glideRef.current;

    const { progress, shown } = interrupt(parts, running, before);

    glideRef.current = null;

    const moves = before !== null && !isStacked() && !reducedMotion();

    if (moves) {
      keepLeaving(parts.slide, before.held, before.panelWidth);
    }

    const after = measure(parts);
    // Changed again mid-glide: go on from wherever it has got to.
    const from = before && running && progress !== null ? between(running.from, before, progress) : before;

    shapeRef.current = after;

    if (!from || !moves) {
      giveSize(parts);

      return;
    }

    const animations = glide(parts, { from, to: after, shown });
    const current = { from, animations, moving: new Set([before.held.layer, after.held.layer]) };
    const isCurrent = () => glideRef.current === current;

    glideRef.current = current;

    // Everything sets off together, once the player's picture has been taken.
    const waiting = animations.filter(({ id }) => id !== AT_ONCE);

    for (const animation of waiting) {
      animation.pause();
    }

    const setOff = async () => {
      await morph(parts, from.videoWidth, isCurrent);

      if (!isCurrent()) {
        return;
      }

      for (const animation of waiting) {
        animation.play();
      }

      await Promise.allSettled(animations.map(async ({ finished }) => finished));

      if (isCurrent()) {
        settle(parts);

        for (const animation of animations) {
          animation.cancel();
        }

        // The window may have changed size since it set off.
        giveSize(parts);
        glideRef.current = null;
      }
    };

    void setOff();
    // `shape` is the trigger.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [stageRef, shape]);

  // What shows now is what leaves in the next change. After the effect above,
  // which has to know what showed before this one.
  useLayoutEffect(() => {
    const parts = stageRef.current && partsOf(stageRef.current);

    if (!parts || !shapeRef.current) {
      return;
    }

    const before = shapeRef.current.held.layer;
    const now = heldBy(parts.slide);

    shapeRef.current = { ...shapeRef.current, held: now };

    if (before && now.layer && before !== now.layer && !glideRef.current && !isStacked() && !reducedMotion()) {
      void swapLayers(before, now.layer);
    }
    // `held` is the trigger.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [stageRef, held]);

  // A window resized since is where the next change starts from.
  useLayoutEffect(() => {
    const stage = stageRef.current;

    if (!stage) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const parts = partsOf(stage);

      shapeRef.current = parts && measure(parts);

      if (parts && !glideRef.current) {
        giveSize(parts);
      }
    });

    observer.observe(stage);

    // By itself, the video changes size without the stage doing so.
    const frame = partsOf(stage)?.frame;

    if (frame) {
      observer.observe(frame);
    }

    return () => observer.disconnect();
  }, [stageRef]);
};
