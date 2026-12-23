// An index that plays: the lines of a list, cut to the shape of a play button,
// with the one playing picked out in red. The same mark as public/favicon.svg,
// which the PNG icons and the link preview were drawn from: change them together.
const LINES = [10, 18, 26, 18, 10];

export const Mark = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 26 28" aria-hidden className={className}>
    {LINES.map((width, index) => (
      <rect
        // Fixed lines, never reordered.
        // eslint-disable-next-line react/no-array-index-key
        key={index}
        y={index * 6}
        width={width}
        height="4"
        rx="2"
        className={index === 2 ? "fill-primary" : "fill-current"}
      />
    ))}
  </svg>
);

export const Wordmark = () => (
  <span className="flex items-center gap-2.5 whitespace-nowrap select-none mobile:gap-1.5">
    <Mark className="h-6 w-auto mobile:h-5.5" />
    <span className="text-[20px] font-bold tracking-[-0.045em] mobile:text-[clamp(16px,4.6vw,18px)]">
      PKA <span className="font-medium">Index</span>
    </span>
  </span>
);
