import { createStore } from "@/lib/store";

// What the player reports, for whoever needs to know. Only the controller
// sets these.

export const playerReady = createStore(false);
// The video on screen, once it has been seen playing rather than only cued.
export const playedVideo = createStore<string | null>(null);
// The finished video that is about to start over, until it plays or is moved.
export const startingOver = createStore<string | null>(null);
// The video the player has something to show for, whether or not it is playing.
export const videoOnScreen = createStore<string | null>(null);
// YouTube's script didn't load: Player says so and offers to try again.
export const playerFailed = createStore(false);
