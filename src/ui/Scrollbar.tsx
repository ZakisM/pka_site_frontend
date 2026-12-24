import { useEffect, useRef } from "react";
import { reducedMotion } from "@/lib/motion";

const SHORTEST_PX = 36;
const SETTLE_MS = 300;
// A wheel counts in pixels or in lines (or in pages).
const WHEEL_UNITS = [1, 18];

interface ScrollbarProps {
  // The element that scrolls. It hides the browser's own bar.
  scrollRef: React.RefObject<HTMLElement | null>;
  shown?: boolean;
  className?: string;
}

/**
 * A scrollbar over the edge of a panel, beside what scrolls: always there when
 * there is more to see, taking no width from it, and alike on every system.
 * Only for looks and the mouse: the wheel, touch and keys are the browser's.
 */
export const Scrollbar = ({ scrollRef, shown = true, className = "" }: ScrollbarProps) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const scroller = scrollRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;

    if (!shown || !scroller || !track || !thumb) {
      return;
    }

    // Pixels scrolled for each one the thumb moves.
    let ratio = 0;

    const move = () => {
      thumb.style.transform = `translateY(${ratio > 0 ? scroller.scrollTop / ratio : 0}px)`;
    };
    let grabbed: { y: number; top: number } | null = null;
    let last = { content: 0, view: 0, length: 0, at: 0 };
    const measure = () => {
      const { scrollHeight, clientHeight } = scroller;
      const room = track.clientHeight;
      const length = Math.max(SHORTEST_PX, (room * clientHeight) / scrollHeight);
      const needed = scrollHeight > clientHeight + 1 && room > length;
      const wasShown = thumb.hidden === false;

      thumb.hidden = !needed;
      ratio = needed ? (scrollHeight - clientHeight) / (room - length) : 0;
      thumb.style.height = `${length}px`;
      move();

      const at = ratio > 0 ? scroller.scrollTop / ratio : 0;

      // More came in at the end: it eases to its new place rather than jumping,
      // on top of following the scroll. Not while it is held.
      if (needed && wasShown && last.view === clientHeight && last.content !== scrollHeight && !grabbed) {
        thumb.animate([{ transform: `translateY(${last.at - at}px) scaleY(${last.length / length})` }, {}], {
          duration: reducedMotion() ? 0 : SETTLE_MS,
          easing: "ease-out",
          composite: "add",
        });
      }

      last = { content: scrollHeight, view: clientHeight, length, at };
    };

    // What is in it can grow without it: watch each part, and for new ones.
    const sizes = new ResizeObserver(measure);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(scroller);
      sizes.observe(track);

      for (const child of scroller.children) {
        sizes.observe(child);
      }
    };
    const parts = new MutationObserver(watch);

    const grab = (event: PointerEvent) => {
      if (event.button === 0) {
        event.preventDefault();
        thumb.setPointerCapture(event.pointerId);
        grabbed = { y: event.clientY, top: scroller.scrollTop };
        thumb.dataset.grabbed = "";
        // For whatever else moves it (watch/useFollowActive).
        scroller.dataset.grabbed = "";
      }
    };
    const drag = (event: PointerEvent) => {
      if (grabbed) {
        scroller.scrollTop = grabbed.top + (event.clientY - grabbed.y) * ratio;
      }
    };
    const drop = () => {
      grabbed = null;
      delete thumb.dataset.grabbed;
      delete scroller.dataset.grabbed;
    };
    // The thumb is beside what scrolls, not in it. Ours alone: a browser that
    // takes the wheel to the list by itself would move it twice as far.
    const wheel = (event: WheelEvent) => {
      const { deltaY, deltaMode, ctrlKey } = event;

      // Zooming the page.
      if (ctrlKey) {
        return;
      }

      event.preventDefault();
      scroller.scrollTop += deltaY * (WHEEL_UNITS[deltaMode] ?? scroller.clientHeight);
    };

    watch();
    parts.observe(scroller, { childList: true });
    scroller.addEventListener("scroll", move, { passive: true });
    thumb.addEventListener("wheel", wheel, { passive: false });
    thumb.addEventListener("pointerdown", grab);
    thumb.addEventListener("pointermove", drag);
    thumb.addEventListener("lostpointercapture", drop);

    return () => {
      sizes.disconnect();
      parts.disconnect();
      scroller.removeEventListener("scroll", move);
      drop();
      thumb.removeEventListener("wheel", wheel);
      thumb.removeEventListener("pointerdown", grab);
      thumb.removeEventListener("pointermove", drag);
      thumb.removeEventListener("lostpointercapture", drop);
    };
  }, [scrollRef, shown]);

  return (
    <div ref={trackRef} aria-hidden data-shown={shown} className={`scrollbar ${className}`}>
      <div ref={thumbRef} hidden className="scrollbar-thumb" />
    </div>
  );
};
