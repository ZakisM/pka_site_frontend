import { displayTitle, numberBeside } from "@/lib/titles";
import { markRecent, usePosition, useRecentEpisodes } from "@/player/watchHistory";
import { useActiveMoment, useStartRequest } from "@/watch/useWatchState";
import { useCloseSearch, usePanel, useToggleBrowse } from "@/lib/panels";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ambient } from "./Ambient";
import { EpisodeBar } from "@/watch/EpisodeBar";
import { EpisodesPanel } from "@/browse/EpisodesPanel";
import { MomentsRail } from "@/watch/MomentsRail";
import type { PkaEpisodeWithAll } from "@/lib/api";
import { Player } from "@/player/Player";
import { RelatedMoments } from "@/watch/RelatedMoments";
import { SearchPanel } from "@/search/SearchPanel";
import { UpNext } from "@/watch/UpNext";
import { Welcome } from "@/home/Welcome";
import { land } from "@/lib/flight";
import { useMomentFilter } from "@/watch/useMomentFilter";
import { useSearch } from "@tanstack/react-router";
import { useStageMotion } from "./useStageMotion";

// Esc closes the panel from anywhere. The search box and the moment filter
// answer their own Esc, and mark it handled.
const useEscape = (panel: ReturnType<typeof usePanel>) => {
  const closeSearch = useCloseSearch();
  const toggleBrowse = useToggleBrowse();

  useEffect(() => {
    if (panel === "moments") {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        (panel === "search" ? closeSearch : toggleBrowse)();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panel, closeSearch, toggleBrowse]);
};

interface StageProps {
  episode: PkaEpisodeWithAll;
  // Home shows the last episode, ready to go on with, but opening home is not
  // opening that episode.
  home: boolean;
  urlTimestamp: unknown;
}

/**
 * The video, and one panel beside it (below it when stacked) that changes
 * shape for what it holds: the episode's moments, search, every episode, or a
 * welcome. The video makes room for it and never leaves the page. Nothing is
 * drawn over the player: YouTube's own controls are the only chrome inside it.
 */
export const Stage = ({ episode, home, urlTimestamp }: StageProps) => {
  const { videoId, title, lengthSeconds } = episode.youtubeDetails;
  const episodeNumber = episode.episode.number;

  const panel = usePanel();
  const query = useSearch({ strict: false, select: (search) => search.q });
  const position = usePosition(videoId);
  const activeIndex = useActiveMoment(episode.events, position);
  const active = episode.events[activeIndex];
  const start = useStartRequest(episodeNumber, urlTimestamp);
  const filter = useMomentFilter(episodeNumber);
  const started = position >= 1;
  const newcomer = useRecentEpisodes().length === 0;
  const welcome = home && newcomer && !started;

  useEscape(panel);

  useEffect(() => {
    if (!home || started) {
      markRecent(episodeNumber);
    }
  }, [home, started, episodeNumber]);

  useEffect(() => {
    const page = home
      ? undefined
      : [numberBeside(title, episodeNumber), displayTitle(title)].filter(Boolean).join(" · ");
    const showing = query ?? page;

    document.title = showing === undefined ? "PKA Index" : `${showing} · PKA Index`;
  }, [home, query, episodeNumber, title]);

  // A picked episode's picture lands in the player's frame.
  const frameRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => (frameRef.current ? land(episodeNumber, frameRef.current) : undefined), [episodeNumber]);

  // Kept once opened, so it reopens at once and where it was left.
  const [browsed, setBrowsed] = useState(panel === "browse");

  if (panel === "browse" && !browsed) {
    setBrowsed(true);
  }

  const showing = panel === "moments" && welcome ? "welcome" : panel;
  const stageRef = useRef<HTMLElement | null>(null);

  // After the picture's landing above, which has to see where the frame ends up.
  useStageMotion(stageRef, showing);

  return (
    <>
      <Ambient videoId={videoId} fraction={started ? position / lengthSeconds : undefined} />
      <div className="stage-box">
        <main ref={stageRef} className="stage" data-panel={showing}>
          <div className="stage-video">
            <div ref={frameRef} className="stage-frame">
              <Player videoId={videoId} start={start} />
            </div>
          </div>
          <div className="stage-bar">
            <EpisodeBar
              key={episodeNumber}
              episode={episode}
              activeIndex={activeIndex}
              filter={filter}
              momentsShown={showing === "moments"}
            />
            {showing === "browse" && <UpNext events={episode.events} activeIndex={activeIndex} />}
          </div>
          <div className="stage-panel">
            <span aria-hidden className="panel-glass glass" />
            <div className="panel-clip">
              <div className="panel-slide">
                {/* Keyed per episode so its follow state starts fresh. */}
                <MomentsRail
                  key={episodeNumber}
                  events={episode.events}
                  activeIndex={activeIndex}
                  filter={filter}
                  shown={showing === "moments"}
                />
                {showing === "welcome" && <Welcome newest={episodeNumber} />}
                {showing === "search" && (
                  <SearchPanel playing={active && { episodeNumber, timestamp: active.timestamp }} />
                )}
                {browsed && (
                  <EpisodesPanel shown={showing === "browse"} playing={started ? episodeNumber : undefined} />
                )}
              </div>
            </div>
          </div>
          {showing === "moments" && <RelatedMoments episodeNumber={episodeNumber} moment={active} />}
        </main>
      </div>
    </>
  );
};
