// What shows while something loads. The rules live in styles/loading.css.

/** Beside a line of text. Over the video, YouTube has a ring of its own. */
export const Spinner = ({ label }: { label: string }) => <output aria-label={label} className="spinner" />;

// Route / page load. 2px tall, sits under the header, never shifts layout.
export const ScanBar = () => <div aria-hidden className="pka-scan" />;

interface SkeletonProps {
  className?: string;
  soft?: boolean;
  // Staggers the sheen so a column of rows does not read as one pattern.
  delay?: number;
  style?: React.CSSProperties;
}

// Use wherever the shape of the result is already known, so nothing jumps when
// the data lands.
export const Skeleton = ({ className = "", soft = false, delay = 0, style }: SkeletonProps) => (
  <span
    aria-hidden
    className={`pka-sk ${soft ? "pka-sk--soft" : ""} ${className}`}
    style={{
      ...style,
      ...(delay ? { "--d": `${delay}s` } : {}),
    }}
  />
);
