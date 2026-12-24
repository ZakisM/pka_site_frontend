/**
 * The first item for which `reached` holds, found by halving: it must hold for
 * every item after that one too.
 */
const firstWhere = (items: HTMLElement[], reached: (box: DOMRect) => boolean) => {
  let low = 0;
  let high = items.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const item = items[middle];

    if (item && reached(item.getBoundingClientRect())) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }

  return low;
};

/**
 * The first result matching `selector` that starts at `top` or below. Finds its
 * episode first: measuring something inside an episode that is skipped for
 * being off screen (search/farAway) would make the browser lay that episode
 * out.
 */
export const firstResultFrom = (panel: HTMLElement, selector: string, top: number) => {
  const groups = [...panel.querySelectorAll<HTMLElement>(".result-group")];

  for (const group of groups.slice(firstWhere(groups, ({ bottom }) => bottom > top))) {
    const items = [...group.querySelectorAll<HTMLElement>(selector)];

    const found = items[firstWhere(items, (box) => box.top >= top)];

    if (found) {
      return found;
    }
  }

  return null;
};
