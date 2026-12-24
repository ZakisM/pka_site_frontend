// One owner, so one file: what is wanted, sent and seen are read together.
/* eslint-disable max-lines */
import { PlayerState, embedPlayer, loadYouTubeApi } from "@/lib/youtube";
import { claimPosition, positionOf, savePosition, showPosition } from "./watchHistory";
import { pendingAt, settle } from "./settle";
import { playedVideo, playerFailed, playerReady, startingOver, videoOnScreen } from "./playerState";
import type { Pending } from "./settle";
import type { YouTubePlayer } from "@/lib/youtube";
import { spend } from "@/lib/intents";
import { watchProgress } from "@/lib/progress";

/**
 * The one owner of the YouTube iframe. Whatever wants the player to do
 * something asks here, and nothing else holds it.
 *
 * YouTube's API is fire-and-forget: commands cross into the iframe, its
 * getters report a cache that lags, startSeconds is not always honoured, and a
 * seek sent while a video loads can be lost. So no command is trusted to have
 * worked. This keeps what *should* be on screen — a video and, until it has
 * been seen playing there, a position — and a poll compares the player with
 * it and corrects it for as long as it takes. Nothing ever falls back to 0.
 */

export interface StartRequest {
  // Acted on once (see lib/intents): re-renders, Back and reloads resend it.
  id: string;
  // None: go on from where it was left.
  seconds?: number;
  // Play straight away (a click), or wait for the viewer (a link opened cold).
  play: boolean;
}

const POLL_MS = 250;
const FADE_CHECK_MS = 20;
// Many times what it takes: a page in the background may never finish.
const FADE_LIMIT_MS = 1500;
// YouTube's script came, but not its player: blocked, or the connection went.
const GIVE_UP_MS = 20_000;
const SWITCH_RETRY_MS = 3000;
const SWITCH_RETRIES = 2;
// A video that hasn't started by then is waiting to be pressed, and what the
// player says is about it.
const UNSTARTED_MS = 1500;
// More than it plays between two polls.
const SCRUBBED_SECONDS = 4;

const timers: {
  poll?: ReturnType<typeof setInterval>;
  reset?: ReturnType<typeof setTimeout>;
  giveUp?: ReturnType<typeof setTimeout>;
} = {};

let host: HTMLElement | null = null;
// What `host` is in, from which the iframe takes its place.
let box: HTMLElement | null = null;
let creatingIn: HTMLElement | null = null;
let yt: YouTubePlayer | null = null;
let ready = false;

// What should be on screen.
let videoId: string | null = null;
let length = 0;
let wantPlay = false;
let pending: Pending | null = null;
// The video last sent to the iframe: tells a switch from a seek.
// `fresh` once what the player reports is about it: straight after a switch it
// still says "playing", of the last one.
let sent: { videoId: string; seconds: number; at: number; retries: number; seen: boolean; fresh: boolean } | null =
  null;
// Asked for before the iframe could take commands, so sent once it can.
let unsent = false;

const now = () => Date.now();

const publish = (seconds: number) => {
  // Once a second is plenty, for the UI and for the saved position.
  if (videoId !== null && Math.floor(seconds) !== Math.floor(positionOf(videoId))) {
    savePosition(videoId, seconds);
  }
};

// Load rather than cue when it should play: a load is never dropped, and if
// it starts from 0 anyway the poll moves it.
const switchVideo = (player: YouTubePlayer, id: string, seconds: number) => {
  if (wantPlay) {
    player.loadVideoById(id, Math.floor(seconds));
  } else {
    player.cueVideoById(id, Math.floor(seconds));
  }
};

const switching: { timer?: ReturnType<typeof setTimeout> } = {};

// Asked of the page rather than timed: a busy one starts the fade late.
const fadedOut = () => {
  const fading = document.querySelector(".player-host");

  return !fading || Number(getComputedStyle(fading).opacity) === 0;
};

// YouTube clears the last video to black at once: only when it is out of sight.
const switchOnceFaded = (id: string) => {
  const asked = now();
  const change = () => {
    if (yt && videoId === id) {
      switchVideo(yt, id, pending?.seconds ?? positionOf(id));
    }
  };

  clearTimeout(switching.timer);

  if (videoOnScreen.get() === null) {
    change();
  } else {
    const check = () => {
      if (fadedOut() || document.hidden || now() - asked > FADE_LIMIT_MS) {
        change();
      } else {
        switching.timer = setTimeout(check, FADE_CHECK_MS);
      }
    };

    check();
  }
};

const send = () => {
  if (!yt || !ready || videoId === null) {
    unsent = true;

    return;
  }

  unsent = false;
  const seconds = pending?.seconds ?? positionOf(videoId);
  // Seen, then left: the viewer picked another video inside YouTube's player.
  const left = sent?.seen === true && yt.getVideoData()?.video_id !== videoId;

  if (sent?.videoId === videoId && !left) {
    yt.seekTo(seconds, true);

    if (wantPlay) {
      yt.playVideo();
    }
  } else {
    sent = { videoId, seconds, at: now(), retries: 0, seen: false, fresh: false };
    switchOnceFaded(videoId);
  }

  if (pending) {
    pending.seekedAt = now();
  }
};

// Points the player at `seconds` of the current video, and keeps it there
// until it is seen playing from it.
const aim = (seconds: number, play: boolean) => {
  pending = pendingAt(seconds, now());
  wantPlay = play;
  startingOver.set(null);

  if (play) {
    publish(seconds);
  } else if (videoId !== null) {
    showPosition(videoId, seconds);
  }

  send();
};

// Where the video goes on from. A finished one starts over, which isn't saved
// until it plays: opening it leaves it watched.
const goOnFrom = (id: string) => {
  const left = positionOf(id);
  const finished = watchProgress(left, length)?.finished === true;

  startingOver.set(finished ? id : null);
  pending = pendingAt(finished ? 0 : left, now());
};

const goOn = (id: string, play: boolean) => {
  goOnFrom(id);
  wantPlay = play;
  send();
};

// Another tab moved the video this one only has ready: go on from there.
const moved = (id: string) => {
  if (playedVideo.get() === id) {
    return false;
  }

  // As the poll finds it once it plays: a seek now would start it.
  queueMicrotask(() => {
    if (videoId === id) {
      goOnFrom(id);
    }
  });

  return true;
};

// The old video still up long after a switch means it was lost: resend it.
// Once the new one has been seen, another video is the viewer's own pick.
const retrySwitch = (player: YouTubePlayer, id: string, showing: string) => {
  if (showing !== "" && sent && !sent.seen && now() - sent.at > SWITCH_RETRY_MS && sent.retries < SWITCH_RETRIES) {
    sent = { ...sent, at: now(), retries: sent.retries + 1 };
    switchVideo(player, id, pending?.seconds ?? positionOf(id));
  }
};

const sentAgo = () => now() - (sent?.at ?? 0);

const isFresh = (state: PlayerState) => {
  if (sent && ((state !== PlayerState.PLAYING && state !== PlayerState.PAUSED) || sentAgo() > UNSTARTED_MS)) {
    sent.fresh = true;
  }

  return sent?.fresh === true;
};

// Scrubbed before it had played, while it waited to be pressed or was slow to
// load: it plays from somewhere it was never sent. (A position YouTube ignores
// leaves it at 0.) Not once a moment is asked for: that seek may have been lost.
const scrubbedByViewer = (state: PlayerState, time: number) =>
  (!wantPlay || pending?.seconds === sent?.seconds) &&
  // Having played, it buffers for a scrub, and says where to only the once.
  (state === PlayerState.PLAYING || (state === PlayerState.BUFFERING && playedVideo.get() === videoId)) &&
  sentAgo() > UNSTARTED_MS &&
  Math.min(time, Math.abs(time - (sent?.seconds ?? 0))) > SCRUBBED_SECONDS;

const poll = () => {
  if (!yt || !ready || videoId === null) {
    return;
  }

  const state = yt.getPlayerState();
  const showing = yt.getVideoData()?.video_id ?? "";

  const fresh = isFresh(state);

  // Mid-switch the clock is the old video's and means nothing here.
  if (showing !== videoId) {
    retrySwitch(yt, videoId, showing);

    return;
  }

  if (sent) {
    sent.seen = true;
  }

  if (!fresh) {
    return;
  }

  if (state === PlayerState.PLAYING) {
    playedVideo.set(videoId);
    startingOver.set(null);
  }

  // Told to play and not started, it is black: the picture stays (Player gives up on it).
  if (state !== PlayerState.BUFFERING && (state !== PlayerState.UNSTARTED || (!wantPlay && sentAgo() > UNSTARTED_MS))) {
    videoOnScreen.set(videoId);
  }

  const time = yt.getCurrentTime();

  if (scrubbedByViewer(state, time)) {
    pending = null;
  }

  if (pending) {
    const verdict = settle(pending, { state, time, at: now() });

    if (verdict === "seek") {
      yt.seekTo(pending.seconds, true);
      pending.seekedAt = now();
    } else if (verdict !== "wait") {
      pending = null;
    }
  }

  // Not played yet: nothing has moved. Saving it regardless would write it
  // back after another tab moved or cleared it (home sits like this).
  if (playedVideo.get() !== videoId) {
    return;
  }

  // While a position is pending the UI shows it, not the stale clock.
  publish(pending ? pending.seconds : time);
};

const onReady = () => {
  ready = true;
  playerReady.set(true);
  clearTimeout(timers.giveUp);
  clearInterval(timers.poll);
  timers.poll = setInterval(poll, POLL_MS);

  if (unsent) {
    send();
  }
};

const destroy = () => {
  clearInterval(timers.poll);
  clearTimeout(timers.giveUp);
  yt?.destroy();
  yt = null;
  ready = false;
  creatingIn = null;
  playerReady.set(false);
  playerFailed.set(false);
};

const giveUp = () => {
  destroy();
  playerFailed.set(true);
};

const create = async () => {
  const element = host;

  if (!element || videoId === null || yt || creatingIn === element) {
    return;
  }

  creatingIn = element;
  playerFailed.set(false);

  const api = await loadYouTubeApi().catch(() => null);

  // Taken out, or moved to another element, while the script loaded: either
  // way destroy() has cleared this.
  if (creatingIn !== element) {
    return;
  }

  if (!api) {
    creatingIn = null;
    playerFailed.set(true);

    return;
  }

  creatingIn = null;

  // Given up on before, and not put back.
  if (!element.isConnected) {
    box?.replaceChildren(element);
  }

  sent = {
    videoId,
    seconds: pending?.seconds ?? positionOf(videoId),
    at: now(),
    retries: 0,
    seen: false,
    fresh: true,
  };
  unsent = false;
  // Whatever is wanted by now, not when creation began: a navigation can land
  // while the API script loads.
  yt = embedPlayer(api, element, {
    videoId,
    startSeconds: pending?.seconds ?? positionOf(videoId),
    autoplay: wantPlay,
    onReady,
    onStateChange: poll,
  });
  timers.giveUp = setTimeout(giveUp, GIVE_UP_MS);
};

const reset = () => {
  destroy();
  host = null;
  videoId = null;
  claimPosition(null);
  playedVideo.set(null);
  videoOnScreen.set(null);
  startingOver.set(null);
  wantPlay = false;
  pending = null;
  sent = null;
  unsent = false;
};

export const player = {
  /**
   * Shows `id`. A new video starts where a new `start` asks, or else where it
   * was left; the same video only moves for a new `start`.
   */
  request: (id: string, start: StartRequest | undefined, lengthSeconds: number) => {
    const fresh = start !== undefined && spend(start.id);

    length = lengthSeconds;

    if (id !== videoId) {
      videoId = id;
      claimPosition(id, moved);
      playedVideo.set(null);

      if (fresh && start.seconds !== undefined) {
        aim(start.seconds, start.play);
      } else {
        // Switching videos inside a running player keeps it playing.
        goOn(id, fresh ? start.play : yt !== null);
      }

      // Only now: whether one was on screen decides when to switch.
      videoOnScreen.set(null);

      void create();
    } else if (fresh && start.seconds !== undefined) {
      aim(start.seconds, start.play);
    } else if (fresh && playedVideo.get() === id) {
      // Already where it should be.
      yt?.playVideo();
    } else if (fresh) {
      goOn(id, start.play);
    }
  },

  // A moment in the video on screen: the moments rail.
  seek: (seconds: number) => {
    if (videoId !== null) {
      aim(seconds, true);
    }
  },

  // Puts the iframe in `element`; the returned function takes it out a tick
  // later, so an immediate re-attach to the same element (React re-running
  // effects in development) keeps the player and its requests.
  attach: (element: HTMLElement) => {
    clearTimeout(timers.reset);

    if (element !== host) {
      destroy();
      host = element;
      box = element.parentElement;
    }

    void create();

    return () => {
      timers.reset = setTimeout(reset, 0);
    };
  },

  // After YouTube's script or its player failed to load, or while it still hasn't.
  retry: () => {
    if (yt && !ready) {
      destroy();
    }

    void create();
  },
};
