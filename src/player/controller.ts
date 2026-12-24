// One file, over the line limit, because what is wanted, sent and seen only
// make sense together.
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
// Far longer than the fade takes. A background tab may never finish it.
const FADE_LIMIT_MS = 1500;
// YouTube's script loaded but its player never became ready: it was blocked, or
// the connection went.
const GIVE_UP_MS = 20_000;
const SWITCH_RETRY_MS = 3000;
const SWITCH_RETRIES = 2;
// How long after a switch the player's state can still be about the last video.
const UNSTARTED_MS = 1500;
// Further than playback can move between two polls.
const SCRUBBED_SECONDS = 4;

const timers: {
  poll?: ReturnType<typeof setInterval>;
  reset?: ReturnType<typeof setTimeout>;
  giveUp?: ReturnType<typeof setTimeout>;
} = {};

let host: HTMLElement | null = null;
// The parent of `host`, needed because the iframe replaces `host` itself.
let box: HTMLElement | null = null;
let creatingIn: HTMLElement | null = null;
let yt: YouTubePlayer | null = null;
let ready = false;

// What should be on screen.
let videoId: string | null = null;
let length = 0;
let wantPlay = false;
let pending: Pending | null = null;
// The video last sent to the iframe, which tells a switch from a seek. `seen`
// once the player reports this video. `fresh` once its state is about this
// video too: straight after a switch it still says "playing", meaning the last
// one.
let sent: { videoId: string; seconds: number; at: number; retries: number; seen: boolean; fresh: boolean } | null =
  null;
// Something was requested before the iframe could take commands: send it once
// it can.
let unsent = false;

const now = () => Date.now();

const publish = (seconds: number) => {
  // Once a second is plenty, for the UI and for the saved position.
  if (videoId !== null && Math.floor(seconds) !== Math.floor(positionOf(videoId))) {
    savePosition(videoId, seconds);
  }
};

// Load rather than cue when it should play: a load is never dropped, and if it
// starts from 0 anyway the poll moves it.
const switchVideo = (player: YouTubePlayer, id: string, seconds: number) => {
  if (wantPlay) {
    player.loadVideoById(id, Math.floor(seconds));
  } else {
    player.cueVideoById(id, Math.floor(seconds));
  }
};

const switching: { timer?: ReturnType<typeof setTimeout> } = {};

// Asks the page rather than timing it, because a busy page starts the fade
// late.
const fadedOut = () => {
  const fading = document.querySelector(".player-host");

  return !fading || Number(getComputedStyle(fading).opacity) === 0;
};

// Switching makes YouTube show black at once, so wait until the last video has
// faded out.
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
  // This video was on screen and no longer is: the viewer picked another one
  // inside YouTube's player.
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

// Where to resume the video from. A finished one starts over, but that isn't
// saved until it plays: just opening it leaves it marked as watched.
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

// Another tab moved this video while it was only cued here: take that position.
const moved = (id: string) => {
  if (playedVideo.get() === id) {
    return false;
  }

  // Only note the position, for the poll to apply once it plays: seeking a cued
  // video would start it.
  queueMicrotask(() => {
    if (videoId === id) {
      goOnFrom(id);
    }
  });

  return true;
};

// Still showing the last video long after a switch means the switch was lost:
// send it again. Not once the new video has been seen, as another one is then
// the viewer's own pick.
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

// The viewer scrubbed before the video had been seen playing: it is playing
// from somewhere it was never sent. Being near 0 doesn't count, as that is
// where YouTube starts when it ignores a position. Nor does a moment that was
// asked for since: that seek may just have been lost.
const scrubbedByViewer = (state: PlayerState, time: number) =>
  (!wantPlay || pending?.seconds === sent?.seconds) &&
  // Once it has played, a scrub shows up as buffering, with the new position in
  // a single report.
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

  // Unstarted when it was told to play means a black frame: keep our cover over
  // the gap until it starts.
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

  // It hasn't played yet, so nothing has moved. Saving the position anyway
  // would overwrite one that another tab has since changed or cleared.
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

  // The player was given up on earlier, and the host was never put back.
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

      // Must come last: deciding when to switch depends on whether a video was
      // on screen.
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
