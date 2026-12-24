import { useLayoutEffect, useRef } from "react";
import { smoothScroll } from "@/lib/motion";

interface PillGroupProps<T extends string | number> {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  // Draws a background around the choices.
  boxed?: boolean;
  className?: string;
}

/**
 * Choices in a row, with a white pill that slides to the picked one. The pill's
 * two edges each move by transform alone (.pill-start and .pill-end in
 * styles/pills.css), so it slides smoothly while the page is busy.
 */
export const PillGroup = <T extends string | number>({
  label,
  options,
  value,
  onChange,
  boxed = false,
  className = "",
}: PillGroupProps<T>) => {
  const groupRef = useRef<HTMLFieldSetElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const startRef = useRef<HTMLSpanElement | null>(null);
  const endRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const track = trackRef.current;
    const start = startRef.current;
    const end = endRef.current;

    if (!group || !track || !start || !end) {
      return;
    }

    const place = () => {
      const picked = group.querySelector<HTMLElement>("[aria-pressed='true']");

      track.hidden = picked === null;

      if (picked && picked.offsetWidth > 0) {
        const last = group.querySelector<HTMLElement>("button:last-of-type") ?? picked;

        // The full length of the row, which may be wider than what is visible.
        track.style.width = `${last.offsetLeft + last.offsetWidth}px`;
        start.style.transform = `translateX(${picked.offsetLeft}px)`;
        end.style.transform = `translateX(${picked.offsetWidth}px)`;
      }

      return picked;
    };
    const picked = place();

    if (picked && group.scrollWidth > group.clientWidth) {
      group.scrollTo({
        left: picked.offsetLeft - (group.clientWidth - picked.offsetWidth) / 2,
        behavior: smoothScroll(),
      });
    }

    const observer = new ResizeObserver(() => {
      place();
    });

    observer.observe(group);

    return () => observer.disconnect();
    // Triggers: another choice picked, or other choices listed.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [value, options.length]);

  return (
    <fieldset
      ref={groupRef}
      aria-label={label}
      className={`relative flex min-w-0 ${boxed ? "shrink-0 rounded-xl bg-white/8 p-[3px]" : ""} ${className}`}
    >
      <span ref={trackRef} aria-hidden className={`pill-track ${boxed ? "inset-y-[3px]" : "inset-y-0"}`}>
        <span ref={startRef} className="pill-start">
          <span ref={endRef} className="pill-end" />
        </span>
      </span>
      {/* The picked choice gets a layer of its own (will-change). Without it
          Safari draws the pill, which has one, over the text. */}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={`relative shrink-0 cursor-pointer rounded-[10px] px-2.5 font-medium whitespace-nowrap tabular-nums text-white/77 transition-colors duration-200 hover:text-ink aria-pressed:font-semibold aria-pressed:text-on-white aria-pressed:will-change-transform ${
            boxed ? "h-8.5 mobile:h-10 mobile:flex-1" : "h-9.5 mobile:h-11 mobile:px-3.5"
          }`}
          onClick={() => onChange(option.value)}
        >
          <span className="pill-label" data-label={option.label}>
            {option.label}
          </span>
        </button>
      ))}
    </fieldset>
  );
};
