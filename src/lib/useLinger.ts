import { useEffect, useState } from "react";

/**
 * Returns the value, and keeps returning it for `lingersMs` after it is gone,
 * so its exit can be seen.
 */
export const useLinger = <T>(value: T | undefined, lingersMs: number) => {
  const [last, setLast] = useState(value);

  if (value !== undefined && value !== last) {
    setLast(value);
  }

  useEffect(() => {
    if (value !== undefined) {
      return;
    }

    const timer = setTimeout(() => setLast(undefined), lingersMs);

    return () => clearTimeout(timer);
  }, [value, lingersMs]);

  return value ?? last;
};
