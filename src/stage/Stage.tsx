import { displayTitle, numberBeside } from "@/lib/titles";
import { markRecent, usePosition } from "@/player/watchHistory";
import { pageScrolls, useStacked } from "@/lib/layout";
import { playedVideo, startingOver } from "@/player/playerState";
import { stageShown, useCloseSearch, usePanel, useStageShape, useToggleBrowse } from "@/lib/panels";
import { useActiveMoment, useStartRequest } from "@/watch/useWatchState";
import { useEffect, useRef, useState } from "react";
import { Ambient } from "@/ui/Ambient";
import { Blur } from "@/ui/Blur";
import { EpisodeBar } from "@/watch/EpisodeBar";
import { EpisodesPanel } from "@/browse/EpisodesPanel";
import { MomentsRail } from "@/watch/MomentsRail";
import { PanelTabs } from "./PanelTabs";
import type { PkaEpisodeWithAll } from "@/lib/api";
import { Player } from "@/player/Player";
import { RelatedMoments } from "@/watch/RelatedMoments";
import { SEEN_TO_GO_MS } from "@/lib/motion";
import { SearchPanel } from "@/search/SearchPanel";
import type { Tab } from "./PanelTabs";
import { Timeline } from "@/watch/Timeline";
import { searchTerms } from "@/lib/searchTerms";
import { thumbnailUrl } from "@/lib/youtube";
import { useKeepPlace } from "./useKeepPlace";
import { useLinger } from "@/lib/useLinger";
import { useOnce } from "@/lib/useOnce";
import { useSearch } from "@tanstack/react-router";
import { useStageMotion } from "./useStageMotion";
import { useStore } from "@/lib/store";

// Esc closes the panel from anywhere. The search box handles its own Esc, and
// marks it as handled.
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

const NO_TERMS: string[] = [];

// Well after the first page has loaded.
const READY_MS = 2500;

interface StageProps {
  episode: PkaEpisodeWithAll;
  // Home shows the last episode, ready to go on with, but opening home is not
  // opening that episode.
  home: boolean;
  urlTimestamp: unknown;
}

/**
 * The video, and one panel beside it (below it when stacked) holding the
 * episode's moments, search or every episode. The panel changes size for what
 * it holds, and the video makes room without ever leaving the page. Nothing is
 * drawn over the player: YouTube's own controls are the only chrome inside it.
 */
export const Stage = ({ episode, home, urlTimestamp }: StageProps) => {
  const { videoId, title, lengthSeconds } = episode.youtubeDetails;
  const episodeNumber = episode.episode.number;

  const panel = usePanel();
  const shape = useStageShape();
  // Whether the panel has most of the width, rather than the video.
  const wide = shape === "browse" || shape === "search";
  const query = useSearch({ strict: false, select: (search) => search.q });
  const terms = query === undefined ? NO_TERMS : searchTerms(query);
  const played = useStore(playedVideo) === videoId;
  const saved = usePosition(videoId);
  // A finished episode starts over, but is only marked so once it plays.
  const position = useStore(startingOver) === videoId ? 0 : saved;
  const activeIndex = useActiveMoment(episode.events, position);
  const active = episode.events[activeIndex];
  const start = useStartRequest(episodeNumber, lengthSeconds, urlTimestamp);
  const started = position >= 1;

  useEscape(panel);

  useEffect(() => {
    stageShown.set(true);

    return () => stageShown.set(false);
  }, []);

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

  // Beside a result that is playing: the results, or the episode it is from.
  const [tab, setTab] = useState<Tab>("results");

  if (shape !== "results" && tab !== "results") {
    setTab("results");
  }

  const showTab = (next: Tab) => {
    setTab(next);

    // The page is what scrolls: an episode starts at its top. (Results go back
    // to where they were by themselves.)
    if (next === "episode" && pageScrolls()) {
      globalThis.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  const resultsShown = panel === "search" && tab === "results";
  const momentsShown = panel === "moments" || (panel === "search" && tab === "episode");

  // Stays mounted once opened, so it reopens at once where it was left.
  const [browsed, setBrowsed] = useState(panel === "browse");

  if (panel === "browse" && !browsed) {
    setBrowsed(true);
  }

  // The same for what is under the video, which leaves and returns with it.
  const relatedOpened = useOnce(!wide);
  const stacked = useStacked();
  const lastQuery = useLinger(query, SEEN_TO_GO_MS);

  // Rendered ahead of time while the page is idle, so that it opens at once.
  useEffect(() => {
    const timer = setTimeout(() => setBrowsed(true), READY_MS);

    return () => clearTimeout(timer);
  }, []);

  const stageRef = useRef<HTMLElement | null>(null);

  useStageMotion(stageRef, shape, tab);
  useKeepPlace(stageRef);

  return (
    <>
      <Ambient videoId={videoId} fraction={started ? position / lengthSeconds : undefined} />
      <div className="stage-box">
        <main ref={stageRef} className="stage" data-panel={shape} data-wide={wide || undefined}>
          <div className="stage-video">
            <div className="stage-frame">
              <span aria-hidden className="stage-shadow" />
              <div className="stage-player">
                <Blur src={thumbnailUrl(videoId, "jpg")} dots={5} darken={0.45} className="stage-blur" />
                <Player videoId={videoId} lengthSeconds={lengthSeconds} start={start} />
              </div>
            </div>
          </div>
          <div className="stage-bar">
            <EpisodeBar key={episodeNumber} episode={episode} position={position} activeIndex={activeIndex} />
            <Timeline
              episodeNumber={episodeNumber}
              events={episode.events}
              activeIndex={activeIndex}
              terms={terms}
              shown={wide}
            />
          </div>
          <div className="stage-panel">
            <span aria-hidden className="panel-glass glass" />
            <div className="panel-clip">
              <div className="panel-slide">
                <PanelTabs tab={tab} shown={shape === "results"} onChange={showTab} />
                {/* Keyed per episode so its follow state starts fresh. */}
                <MomentsRail
                  key={episodeNumber}
                  events={episode.events}
                  activeIndex={activeIndex}
                  terms={terms}
                  shown={momentsShown}
                >
                  {stacked && <RelatedMoments inPanel episodeNumber={episodeNumber} moment={active} />}
                </MomentsRail>
                {lastQuery !== undefined && (
                  <SearchPanel
                    query={lastQuery}
                    shown={resultsShown}
                    playingEpisode={played ? episodeNumber : undefined}
                    playing={active && { episodeNumber, timestamp: active.timestamp }}
                  />
                )}
                {browsed && <EpisodesPanel shown={panel === "browse"} playing={played ? episodeNumber : undefined} />}
              </div>
            </div>
          </div>
          {relatedOpened && !stacked && <RelatedMoments away={wide} episodeNumber={episodeNumber} moment={active} />}
        </main>
      </div>
    </>
  );
};
