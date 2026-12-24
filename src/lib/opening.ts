import { episodeQuery, queryClient, resolveRandom } from "./queries";
import type { Resolved } from "./queries";
import { createStore } from "./store";

// The episode that was picked and is still loading.
export const opening = createStore<number | string | null>(null);

interface Failure {
  error: unknown;
  retry: () => Promise<void>;
}

/** The last pick, if it didn't load. What was on screen stays there (ui/Notice). */
export const openFailure = createStore<Failure | null>(null);

// The last pick, and the page it was made from.
let latest: { picked: number | string; from: string } | null = null;

/**
 * Loads what was picked, and only then opens it. Nothing moves until it has
 * arrived and the video plays on, so a slow connection never leaves an
 * animation stuck half way, and a failed one never loses what was being
 * watched.
 */
const openWhenHere = async <T>(picked: number | string, load: () => Promise<T>, go: (loaded: T) => Promise<void>) => {
  const from = globalThis.location.href;

  // A second press while it loads does nothing. The same pick from another page
  // starts again, because the first is abandoned once the page changes.
  if (latest?.picked === picked && latest.from === from) {
    return;
  }

  const asked = { picked, from };

  latest = asked;

  opening.set(picked);
  openFailure.set(null);

  // Something else was picked since, or the viewer went to another page.
  const superseded = () => latest !== asked || globalThis.location.href !== from;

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
    if (latest === asked) {
      latest = null;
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

/** Which episode it is, is only known once it has loaded. */
export const openRandom = async (kind: Random, go: (picked: Resolved) => Promise<void>) =>
  openWhenHere(kind, async () => resolveRandom(queryClient, kind), go);
