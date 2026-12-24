/** The first for which `reached` holds, of a list where it holds for all after that one. */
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
 * The first of the results matching `selector` that starts at `top` or below.
 * By way of the episode it is in: asking where something in one far out of
 * sight is (search/farAway) has the browser lay that episode out to answer.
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
