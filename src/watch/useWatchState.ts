import type { PkaEvent } from "@/lib/api";
import type { StartRequest } from "@/player/controller";
import { useLocation } from "@tanstack/react-router";
import { useMemo } from "react";

// A shared link's ?timestamp is an entry point, honoured when the page is
// loaded with it. Its id is unique to this page load, so it is spent from then
// on: Back to it resumes where the viewer actually was, but a reload of the
// link starts at its moment again.
const PAGE_LOAD = Date.now().toString(36);

const parseTimestamp = (timestamp: unknown, lengthSeconds: number) => {
  // A pasted link arrives as a string; anything unparseable, or past the end,
  // is no timestamp.
  const parsed = Number(timestamp);

  return Number.isFinite(parsed) && parsed > 0 && parsed < lengthSeconds ? parsed : undefined;
};

/**
 * Where this episode should start, if anything asked: the navigation that
 * opened it (see lib/intents), or a shared link. The player acts on each
 * request once.
 */
export const useStartRequest = (
  episodeNumber: number,
  lengthSeconds: number,
  urlTimestamp: unknown,
): StartRequest | undefined => {
  // The location runs ahead of the screen while the next episode loads, so
  // only a request for the episode on screen counts.
  const intent = useLocation({ select: (location) => location.state.playFrom });

  if (intent?.episodeNumber === episodeNumber) {
    return { id: intent.id, seconds: intent.seconds, play: true };
  }

  const seconds = parseTimestamp(urlTimestamp, lengthSeconds);

  return seconds === undefined
    ? undefined
    : { id: `url.${PAGE_LOAD}.${episodeNumber}.${seconds}`, seconds, play: false };
};

/**
 * Index of the moment currently playing, or -1 before the first has started
 * (a cold open, or an episode nobody has timestamped). Derived rather than
 * stored: the position updates once a second and any state here would need
 * resetting on every episode change. Events are ordered, so the active one is
 * the last that has started — which also covers gaps between moments.
 */
export const useActiveMoment = (events: PkaEvent[], position: number) =>
  useMemo(() => events.findLastIndex((event) => event.timestamp <= position), [events, position]);
