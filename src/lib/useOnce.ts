import { useState } from "react";

/** Whether this has ever been so: what is then kept is there at once the next time. */
export const useOnce = (now: boolean) => {
  const [once, setOnce] = useState(now);

  if (now && !once) {
    setOnce(true);
  }

  return once || now;
};
