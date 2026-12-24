import { createStore, useStore } from "@/lib/store";
import { readJson, storageKeys, writeJson } from "@/lib/storage";
import { useSyncExternalStore } from "react";

const local = () => localStorage;

// Positions are kept as a JSON number under the bare video id, which is how
// they have always been stored, so progress saved before carries over.
const VIDEO_ID = /^[\w-]{11}$/u;

const isPosition = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const loadPositions = () => {
  const loaded = new Map<string, number>();

  for (const key of storageKeys(local)) {
    const value = VIDEO_ID.test(key) ? readJson(local, key) : undefined;

    if (isPosition(value)) {
      loaded.set(key, value);
    }
  }

  return loaded;
};

/**
 * How far into each video the viewer got, so an episode resumes where it was
 * left. Replaced rather than mutated on every change, so a render always sees
 * one consistent snapshot.
 */
const positions = createStore<ReadonlyMap<string, number>>(loadPositions());

export const positionOf = (videoId: string) => positions.get().get(videoId) ?? 0;

/** Shows where a link starts a video. It is only saved as the viewer's position once it plays. */
export const showPosition = (videoId: string, seconds: number) => {
  positions.update((previous) => new Map(previous).set(videoId, seconds));
};

export const savePosition = (videoId: string, seconds: number) => {
  if (positions.get().get(videoId) === seconds) {
    return;
  }

  positions.update((previous) => new Map(previous).set(videoId, seconds));
  writeJson(local, videoId, seconds);
};

// The video this tab's player has loaded. Its position is the player's own:
// another tab playing it elsewhere would otherwise overwrite it each second,
// and this tab's player overwrite it back, so both tabs' moments flicked
// between the two places.
let claimed: string | null = null;
// Called when another tab moves the claimed video. Returns true to take that
// position after all.
let onMoved: ((videoId: string) => boolean) | null = null;

const takeStored = (videoId: string) => {
  const value = readJson(local, videoId);

  if (isPosition(value)) {
    positions.update((previous) => new Map(previous).set(videoId, value));
  }
};

/** The player has `videoId` loaded (or nothing): only it moves that position. */
export const claimPosition = (videoId: string | null, moved: ((videoId: string) => boolean) | null = null) => {
  const released = claimed;

  onMoved = moved;
  claimed = videoId;

  // Catch up with whatever other tabs saved while this one held it.
  if (released !== null && released !== videoId) {
    takeStored(released);
  }
};

export const usePosition = (videoId: string) => useSyncExternalStore(positions.subscribe, () => positionOf(videoId));

/** Every position as it is now, for a list that shouldn't reshuffle as one plays. */
export const currentPositions = () => positions.get();

const RECENT_KEY = "recent-episodes";
const RECENT_LIMIT = 30;

const loadRecent = () => {
  const stored = readJson(local, RECENT_KEY);

  return Array.isArray(stored) ? stored.filter((value) => typeof value === "number") : [];
};

// Episode numbers, most recently opened first: home opens on the
// first. Positions alone carry no time, so they can't say which that is.
const recentEpisodes = createStore<readonly number[]>(loadRecent(), (value) => writeJson(local, RECENT_KEY, value));

/** Episode numbers, most recently opened first. */
export const useRecentEpisodes = () => useStore(recentEpisodes);

// The one this tab opened last: another tab's is no reason to swap its video.
let openedHere: number | null = null;

/** The episode opened last, if any has been. */
export const lastEpisode = () => openedHere ?? recentEpisodes.get()[0];

// Another tab watching keeps this one current, except for the video this
// tab's own player has loaded (see claimPosition).
globalThis.addEventListener("storage", ({ storageArea, key }) => {
  if (storageArea !== localStorage) {
    return;
  }

  // Another tab cleared this site's storage: forget it here too, or the next
  // change writes the cleared list back.
  if (key === null) {
    positions.set(loadPositions());
    recentEpisodes.set(loadRecent());
    openedHere = null;

    return;
  }

  if (key === RECENT_KEY) {
    recentEpisodes.set(loadRecent());
  } else if (VIDEO_ID.test(key) && (key !== claimed || onMoved?.(key) === true)) {
    takeStored(key);
  }
});

export const markRecent = (episodeNumber: number) => {
  openedHere = episodeNumber;
  recentEpisodes.update((recent) =>
    recent[0] === episodeNumber
      ? recent
      : [episodeNumber, ...recent.filter((number) => number !== episodeNumber)].slice(0, RECENT_LIMIT),
  );
};
