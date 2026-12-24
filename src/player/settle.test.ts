import { describe, expect, test } from "vite-plus/test";
import { pendingAt, settle } from "./settle";
import { PlayerState } from "@/lib/youtube";

const { PLAYING, PAUSED, BUFFERING, ENDED, VIDEO_CUED, UNSTARTED } = PlayerState;

describe("settle", () => {
  test("there once it has been seen there twice in a row", () => {
    const pending = pendingAt(600, 0);

    expect(settle(pending, { state: PLAYING, time: 600, at: 250 })).toBe("wait");
    expect(settle(pending, { state: PLAYING, time: 600.3, at: 500 })).toBe("reached");
  });

  test("a report from elsewhere in between starts the count again", () => {
    const pending = pendingAt(600, 0);

    settle(pending, { state: PLAYING, time: 600, at: 250 });
    settle(pending, { state: PLAYING, time: 20, at: 500 });
    expect(settle(pending, { state: PLAYING, time: 600, at: 750 })).toBe("wait");
  });

  test("paused there counts too", () => {
    const pending = pendingAt(600, 0);

    settle(pending, { state: PAUSED, time: 600, at: 250 });
    expect(settle(pending, { state: PAUSED, time: 600, at: 500 })).toBe("reached");
  });

  test("away from it, it is asked for again, but not before the last ask could land", () => {
    const pending = pendingAt(600, 0);

    expect(settle(pending, { state: PLAYING, time: 1, at: 500 })).toBe("wait");
    expect(settle(pending, { state: PLAYING, time: 2, at: 1000 })).toBe("seek");
  });

  test("played on elsewhere for long enough, the viewer is believed", () => {
    const pending = pendingAt(600, 0);

    settle(pending, { state: PLAYING, time: 50, at: 1000 });
    expect(settle(pending, { state: PLAYING, time: 62, at: 11_001 })).toBe("abandon");
  });

  test.each([BUFFERING, VIDEO_CUED, UNSTARTED])("not judged before it plays (state %i)", (state) => {
    expect(settle(pendingAt(600, 0), { state, time: 0, at: 60_000 })).toBe("wait");
  });

  test("given up once the video has ended", () => {
    expect(settle(pendingAt(600, 0), { state: ENDED, time: 9000, at: 250 })).toBe("abandon");
  });
});
