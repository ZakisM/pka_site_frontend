import { playerFailed, playerReady, videoOnScreen } from "./playerState";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { StartRequest } from "./controller";
import { player } from "./controller";
import { reconnections } from "@/lib/connection";
import { useStore } from "@/lib/store";

// By now, YouTube's own loading spinner is better than nothing.
const REVEAL_ANYWAY_MS = 4000;

// The video may be changing size at the same moment (stage/useStageMotion).
// Wait for that before fading in: doing both at once drops frames.
const SETTLE_MS = 500;

interface PlayerProps {
  videoId: string;
  lengthSeconds: number;
  start: StartRequest | undefined;
}

/**
 * Whether the player has something to show for `videoId`, rather than the last
 * video or nothing.
 */
const useRevealed = (videoId: string) => {
  const ready = useStore(playerReady);
  const onScreen = useStore(videoOnScreen) === videoId;
  const [settled, setSettled] = useState<string | null>(null);
  const [overdue, setOverdue] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const timer = setTimeout(() => setOverdue(videoId), REVEAL_ANYWAY_MS);

    return () => clearTimeout(timer);
  }, [ready, videoId]);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(videoId), SETTLE_MS);

    return () => clearTimeout(timer);
  }, [videoId]);

  return settled === videoId && (onScreen || overdue === videoId);
};

/**
 * The YouTube iframe. The embed terms allow nothing to be drawn over it, so
 * this renders a bare host element and hands it to the player controller.
 *
 * Until it has something to show the player is transparent. The episode's
 * colours and a pulse of light show through from *behind* the host.
 */
export const Player = ({ videoId, lengthSeconds, start }: PlayerProps) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const failed = useStore(playerFailed);
  const revealed = useRevealed(videoId) || failed;

  // Before attaching, so the iframe is created on the right episode at the
  // right time. In a layout effect, because the start time also decides which
  // moment is highlighted in the first paint. Sending the same request again is
  // harmless: the controller acts on each one once.
  useLayoutEffect(() => {
    player.request(videoId, start, lengthSeconds);
  }, [videoId, lengthSeconds, start]);

  useEffect(() => {
    const host = hostRef.current;

    return host ? player.attach(host) : undefined;
  }, []);

  // The player may have failed to load because the connection was gone.
  useEffect(() => reconnections.subscribe(player.retry), []);

  return (
    <div className="relative isolate size-full">
      {/* YouTube replaces the host element with its iframe, so the fade is on
          the element around it. */}
      <div data-revealed={revealed ? true : undefined} className="player-host">
        <div ref={hostRef} className="size-full" />
      </div>
      <div data-idle={revealed ? true : undefined} className="player-loader">
        <output aria-label="Loading the video" className="player-glow" />
      </div>
      {/* Allowed here: the player failed to load, so there is no iframe to
          cover. */}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
          <p className="text-[15px]/[1.5] text-secondary">
            YouTube’s player didn’t load. A content blocker or the connection may be stopping it.
          </p>
          <button
            type="button"
            className="press glass h-11 cursor-pointer rounded-full px-5 font-medium hover:bg-white/20"
            onClick={player.retry}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
};
