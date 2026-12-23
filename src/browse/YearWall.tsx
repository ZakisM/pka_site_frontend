import { EpisodeCard } from "./EpisodeCard";
import type { EpisodeSummary } from "@/lib/api";
import { memo } from "react";
import { useWindow } from "./useWindow";

declare module "react" {
  interface CSSProperties {
    "--count"?: number;
    "--skipped"?: number;
  }
}

interface YearWallProps {
  year: number;
  episodes: EpisodeSummary[];
  playing: number | undefined;
  onOpen: (episodeNumber: number, card: HTMLElement) => void;
}

/** A year of episodes, as tall as all of them, with the cards near the screen in it. */
const Wall = ({ year, episodes, playing, onOpen }: YearWallProps) => {
  const { wallRef, span } = useWindow(episodes.length);

  return (
    <div
      ref={wallRef}
      data-wall={year}
      className="episode-wall episode-wall-full"
      style={{ "--count": episodes.length, "--skipped": span.skipped }}
    >
      {episodes.slice(span.start, span.end).map((episode) => (
        <EpisodeCard
          key={episode.episodeNumber}
          episode={episode}
          playing={episode.episodeNumber === playing}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
};

export const YearWall = memo(Wall);
