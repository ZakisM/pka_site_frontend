import { playerFailed, playerReady, videoOnScreen } from "./playerState";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { StartRequest } from "./controller";
import { player } from "./controller";
import { reconnections } from "@/lib/connection";
import { useStore } from "@/lib/store";

// A video this slow has YouTube's own spinner to show for it.
const REVEAL_ANYWAY_MS = 4000;

// The video may be growing as it changes (stage/useStageMotion). It does
// that first, and then fades in: both at once drops frames.
const SETTLE_MS = 500;

interface PlayerProps {
  videoId: string;
  lengthSeconds: number;
  start: StartRequest | undefined;
}

/** Whether the player has `videoId` to show, rather than the last one or nothing. */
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
 * The YouTube iframe. Nothing may be drawn over it — YouTube's own controls
 * are the only chrome inside this box, per the embed terms — so this renders a
 * bare host element and hands it to the player controller.
 *
 * Until it has something to show it is transparent, with the episode's colours and a
 * pulse of light to be seen through it. Those sit *behind* the host element, so nothing of ours is
 * ever painted over the player.
 */
export const Player = ({ videoId, lengthSeconds, start }: PlayerProps) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const failed = useStore(playerFailed);
  const revealed = useRevealed(videoId) || failed;

  // Before attaching, so the iframe is created already on the right episode
  // at the right time. Sending the same request again is harmless: the
  // controller acts on each one once.
  // Nor is the page painted before it: where it starts decides the moment shown.
  useLayoutEffect(() => {
    player.request(videoId, start, lengthSeconds);
  }, [videoId, lengthSeconds, start]);

  useEffect(() => {
    const host = hostRef.current;

    return host ? player.attach(host) : undefined;
  }, []);

  // Its script couldn't load without a connection: now there is one.
  useEffect(
    () =>
      reconnections.subscribe(() => {
        if (playerFailed.get()) {
          player.retry();
        }
      }),
    [],
  );

  return (
    <div className="relative isolate size-full">
      {/* YouTube puts its iframe in place of the host, so what fades is around it. */}
      <div data-revealed={revealed ? true : undefined} className="player-host">
        <div ref={hostRef} className="size-full" />
      </div>
      <div data-idle={revealed ? true : undefined} className="player-loader">
        <output aria-label="Loading the video" className="player-glow" />
      </div>
      {/* There is no iframe to draw over: its script never arrived. */}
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
