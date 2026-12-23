import type { SearchSort } from "@/lib/api";
import { createStore } from "@/lib/store";

// Kept for the session, so coming back to results keeps the chosen order.
export const searchSort = createStore<SearchSort>("newest");

// Where each query's results were last scrolled to, for this session: opening
// the kept query again from the box puts them back there. A query typed
// afresh forgets its entry and starts at the top.
export const resultsScroll = new Map<string, number>();
