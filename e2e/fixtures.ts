import { answer, summaryOf, videoIdOf } from "./archive";
import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

declare global {
  // The fake player below, for tests to drive playback with.
  var fakePlayer:
    | {
        scrubTo: (seconds: number) => void;
        pauseVideo: () => void;
        getPlayerState: () => number;
        getCurrentTime: () => number;
        loadVideoById: (id: string, seconds: number) => void;
      }
    | undefined;
  // Set to have the fake player load but never report that it is ready.
  var playerHeld: boolean | undefined;
  // Whatever a test records from inside the page.
  var noted: number[] | undefined;
}

/**
 * A stand-in for YouTube's IFrame API, installed before the app loads so its
 * loader finds `YT` already there: no network, no video, no audio. It answers
 * the player controller the way YouTube does, minus the clock moving.
 */
const installFakeYouTube = () => {
  const CUED = 5;
  const PLAYING = 1;
  const PAUSED = 2;
  const BUFFERING = 3;

  interface Events {
    onReady?: (event: { target: unknown; data: number }) => void;
    onStateChange?: (event: { target: unknown; data: number }) => void;
  }

  class FakePlayer {
    private videoId: string;
    private time: number;
    private state: number;
    private readonly events: Events;

    public constructor(
      host: HTMLElement,
      options: { videoId: string; playerVars: { start: number; autoplay: number }; events: Events },
    ) {
      this.videoId = options.videoId;
      this.time = options.playerVars.start;
      this.state = options.playerVars.autoplay ? PLAYING : CUED;
      this.events = options.events;

      // In place of the host, as YouTube's iframe is.
      const frame = document.createElement("div");

      frame.className = host.className;
      frame.dataset.fakePlayer = "true";
      host.replaceWith(frame);

      if (globalThis.playerHeld !== true) {
        setTimeout(() => {
          this.events.onReady?.({ target: this, data: this.state });
          // For tests to move playback the way YouTube's own controls would,
          // which are not there to be pressed any sooner.
          Object.assign(globalThis, { fakePlayer: this });
        }, 0);
      }
    }

    // As if the viewer dragged YouTube's scrubber and playback carried on.
    public scrubTo(seconds: number) {
      this.time = seconds;
      this.change(PLAYING);
    }

    public cueVideoById(videoId: string, seconds = 0) {
      this.videoId = videoId;
      this.time = seconds;
      this.change(CUED);
    }

    // Reported as YouTube does: the new video's id at once, but still "playing"
    // from the last one, until it starts to load.
    public loadVideoById(videoId: string, seconds = 0) {
      this.videoId = videoId;
      this.time = seconds;
      setTimeout(() => this.change(BUFFERING), 20);
      setTimeout(() => {
        if (this.videoId === videoId && this.state === BUFFERING) {
          this.change(PLAYING);
        }
      }, 60);
    }

    public playVideo() {
      this.change(PLAYING);
    }

    public pauseVideo() {
      this.change(PAUSED);
    }

    public seekTo(seconds: number) {
      this.time = seconds;
    }

    public getCurrentTime() {
      return this.time;
    }

    public getPlayerState() {
      return this.state;
    }

    public getVideoData() {
      return { video_id: this.videoId };
    }

    public destroy() {
      // Nothing to tear down: there is no iframe.
    }

    private change(state: number) {
      this.state = state;
      setTimeout(() => this.events.onStateChange?.({ target: this, data: state }), 0);
    }
  }

  Object.assign(globalThis, { YT: { Player: FakePlayer } });
};

interface Seed {
  // Seconds watched, per episode number.
  watched?: Record<number, number>;
}

// Saved progress, as the app keeps it: a position per video id, and the
// episodes most recently opened.
const seedStorage = ({ positions, recent }: { positions: Record<string, number>; recent: number[] }) => {
  for (const [videoId, seconds] of Object.entries(positions)) {
    localStorage.setItem(videoId, JSON.stringify(seconds));
  }

  localStorage.setItem("recent-episodes", JSON.stringify(recent));
};

export const seed = async (page: Page, { watched = {} }: Seed) => {
  const entries = Object.entries(watched).map(([episode, seconds]) => [Number(episode), seconds] as const);

  await page.addInitScript(seedStorage, {
    positions: Object.fromEntries(entries.map(([episode, seconds]) => [videoIdOf(episode), seconds])),
    recent: entries.map(([episode]) => episode),
  });
};

/**
 * Every page gets the fake API and player, and no traffic leaves the machine:
 * set on the context, so a second tab opened from it gets them too. The
 * preview sends the site's Content-Security-Policy (security-headers.conf),
 * and anything it blocks fails the test: the policy is checked against
 * everything the tests make the app do. That leaves out YouTube's player
 * iframe, which the fake player never creates: its `frame-src` entry is
 * untested here.
 */
export const test = base.extend<{ fakeYouTube: boolean }>({
  // Off for a test of the real IFrame API script, which, like any request
  // leaving the machine, is blocked.
  fakeYouTube: [true, { option: true }],
  context: async ({ context, fakeYouTube }, provide) => {
    const violations: string[] = [];

    context.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) {
        violations.push(message.text());
      }
    });
    if (fakeYouTube) {
      await context.addInitScript(installFakeYouTube);
    }

    await context.route("**/api/v1/**", answer);
    await context.route(/^https?:\/\/(?!localhost)/u, async (route) => route.abort());
    await provide(context);
    expect(violations, "the Content-Security-Policy blocked something").toEqual([]);
  },
});

/** What the fake player is doing: its state (1 playing, 2 paused, 5 cued) and time. */
export const playback = async (page: Page) =>
  page.evaluate(() => ({
    state: globalThis.fakePlayer?.getPlayerState(),
    time: globalThis.fakePlayer?.getCurrentTime(),
  }));

/** Which moment the list marks as playing, and whether it can be seen. */
export const playingMoment = async (page: Page) =>
  page.locator("aside").evaluate((aside) => {
    const active = aside.querySelector("[data-active]");
    const list = active?.parentElement;

    if (!active || !list) {
      return { time: null, inView: false };
    }

    const row = active.getBoundingClientRect();
    const box = list.getBoundingClientRect();

    return {
      time: active.querySelector("time")?.textContent ?? null,
      inView: row.top >= box.top && row.bottom <= box.bottom,
    };
  });

export { expect } from "@playwright/test";
export { COLD_OPEN, SOURCE, TARGET, clock, timestampOf, videoIdOf, yearOf } from "./archive";

export const searchBox = (page: Page) => page.getByRole("textbox", { name: "Search every episode and moment" });

// Cards in the episode list, not those under Continue watching.
export const cardsOf = (page: Page) =>
  page
    .getByRole("region", { name: "All episodes" })
    .locator("section:not([aria-label='Continue watching'], [hidden]) a[href^='/watch/']:not([hidden])");

/**
 * Checks how many episodes are listed. Counts them all, although only the cards
 * near the screen exist.
 */
export const expectListed = async (page: Page, count: number) => {
  await expect
    .poll(async () =>
      page
        .getByRole("region", { name: "All episodes" })
        .locator("[data-wall]")
        .evaluateAll((walls) =>
          walls.reduce((sum, wall) => sum + Number(getComputedStyle(wall).getPropertyValue("--count")), 0),
        ),
    )
    .toBe(count);
};

export const continueCards = (page: Page) =>
  page.getByRole("region", { name: "Continue watching" }).locator("a").filter({ visible: true });

export const openEpisodes = async (page: Page) => {
  const button = page.getByRole("button", { name: "All episodes" });

  // A first visit starts there.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  if ((await button.getAttribute("aria-pressed")) === "false") {
    await button.click();
  }
};

/** An archive of `count` episodes, for a list far longer than the screen. */
export const serveEpisodes = async (page: Page, count: number) =>
  page.route("**/api/v1/episodes", async (route) =>
    route.fulfill({ json: { code: 200, data: Array.from({ length: count }, (_, index) => summaryOf(count - index)) } }),
  );

/** Thumbnails, which otherwise never load: the same red one for every episode, while `up`. */
export const servePictures = async (page: Page, up = () => true) =>
  page.route("https://i.ytimg.com/**", async (route) =>
    up()
      ? route.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="red"/></svg>',
        })
      : route.abort(),
  );
