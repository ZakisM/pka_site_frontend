import type { SearchSort } from "@/lib/api";
import { createStore } from "@/lib/store";

// Kept for the session, so coming back to results keeps the chosen order.
export const searchSort = createStore<SearchSort>("newest");
