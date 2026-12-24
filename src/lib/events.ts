type Modifiers = Pick<MouseEvent, "metaKey" | "ctrlKey" | "shiftKey" | "altKey">;

/** Whether a click on a link opens it in a new tab or window, which is left to the browser. */
export const opensElsewhere = ({ metaKey, ctrlKey, shiftKey, altKey }: Modifiers) =>
  metaKey || ctrlKey || shiftKey || altKey;

/**
 * Calls back when a panel's contents scroll. Listens to the page as well,
 * because that is what scrolls when stacked, and turning a tablet switches
 * between the two (lib/layout). Returns how to stop.
 */
export const onScroll = (panel: HTMLElement, scrolled: () => void) => {
  panel.addEventListener("scroll", scrolled, { passive: true });
  globalThis.addEventListener("scroll", scrolled, { passive: true });

  return () => {
    panel.removeEventListener("scroll", scrolled);
    globalThis.removeEventListener("scroll", scrolled);
  };
};
