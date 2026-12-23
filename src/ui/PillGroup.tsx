import { useLayoutEffect, useRef } from "react";
import { smoothScroll } from "@/lib/motion";

interface PillGroupProps<T extends string | number> {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  // On a surface of its own, for a few choices side by side.
  boxed?: boolean;
  className?: string;
}

/** Choices in a row, with a white pill that slides to the one picked. */
export const PillGroup = <T extends string | number>({
  label,
  options,
  value,
  onChange,
  boxed = false,
  className = "",
}: PillGroupProps<T>) => {
  const groupRef = useRef<HTMLFieldSetElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const pill = pillRef.current;

    if (!group || !pill) {
      return;
    }

    const place = () => {
      const picked = group.querySelector<HTMLElement>("[aria-pressed='true']");

      pill.hidden = picked === null;

      if (picked && picked.offsetWidth > 0) {
        pill.style.width = `${picked.offsetWidth}px`;
        pill.style.transform = `translateX(${picked.offsetLeft}px)`;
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
      <span ref={pillRef} aria-hidden className={`pill left-0 ${boxed ? "inset-y-[3px]" : "inset-y-0"}`} />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={`relative shrink-0 cursor-pointer rounded-[10px] px-2.5 font-medium whitespace-nowrap tabular-nums text-white/77 transition-colors duration-200 hover:text-ink aria-pressed:font-semibold aria-pressed:text-on-white ${
            boxed ? "h-8.5 mobile:h-10 mobile:flex-1" : "h-9.5 mobile:h-11 mobile:px-3.5"
          }`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
};
