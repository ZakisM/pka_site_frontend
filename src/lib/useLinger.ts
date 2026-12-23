import { useEffect, useState } from "react";

/** The value, and for a moment after it is gone, so that it can be seen to go. */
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
