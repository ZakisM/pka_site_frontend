import { useState } from "react";

/** Whether `now` has ever been true. For content that stays mounted once it has been opened. */
export const useOnce = (now: boolean) => {
  const [once, setOnce] = useState(now);

  if (now && !once) {
    setOnce(true);
  }

  return once || now;
};
