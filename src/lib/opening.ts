import { episodeQuery, queryClient, resolveRandom } from "./queries";
import type { Resolved } from "./queries";
import { createStore } from "./store";

// The episode picked from the list and still on its way.
export const opening = createStore<number | string | null>(null);

interface Failure {
  error: unknown;
  retry: () => Promise<void>;
}

/** The last thing asked for didn't load. What was on screen still is (ui/Notice). */
export const openFailure = createStore<Failure | null>(null);

/**
 * Opens what was picked once it is here. Until then nothing moves and the
 * video plays on, so a slow connection never leaves an animation waiting on
 * it half way, and a failed one never costs what was being watched.
 */
const openWhenHere = async <T>(picked: number | string, load: () => Promise<T>, go: (loaded: T) => Promise<void>) => {
  // Pressed again while it loads.
  if (opening.get() === picked) {
    return;
  }

  const from = globalThis.location.href;

  opening.set(picked);
  openFailure.set(null);

  // Another was picked since, or the viewer went somewhere else.
  const superseded = () => opening.get() !== picked || globalThis.location.href !== from;

  try {
    const loaded = await load();

    if (!superseded()) {
      await go(loaded);
    }
  } catch (error) {
    if (!superseded()) {
      openFailure.set({ error, retry: async () => openWhenHere(picked, load, go) });
    }
  } finally {
    if (opening.get() === picked) {
      opening.set(null);
    }
  }
};

export const openEpisode = async (episodeNumber: number, go: () => Promise<void>) =>
  openWhenHere(
    episodeNumber,
    async () => queryClient.query({ ...episodeQuery(String(episodeNumber)), staleTime: "static" }),
    go,
  );

export type Random = "random" | "random-event";

/** Which one it is, is only known once it is here. */
export const openRandom = async (kind: Random, go: (picked: Resolved) => Promise<void>) =>
  openWhenHere(kind, async () => resolveRandom(queryClient, kind), go);
