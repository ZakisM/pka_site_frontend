import { createStore } from "./store";

// Counts the times the connection has come back: whatever gave up while it
// was gone tries again when this changes.
export const reconnections = createStore(0);

globalThis.addEventListener("online", () => reconnections.update((count) => count + 1));
