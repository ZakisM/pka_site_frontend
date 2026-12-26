import type { EpisodeSummary, PkaEvent } from "@/lib/api";
import { allEpisodesQuery, relatedQuery } from "@/lib/queries";
import { formatDuration, formatEpisodeNumber, formatShortDate, formatTimestamp } from "@/lib/time";
import { Link } from "@tanstack/react-router";
import { Thumbnail } from "@/ui/Thumbnail";
import { displayTitle } from "@/lib/titles";
import { playFrom } from "@/lib/intents";
import { useQuery } from "@tanstack/react-query";

// Fills whole rows with either two or three columns.
const COUNT = 6;

interface Suggestion {
  episode: EpisodeSummary;
  // The moment in that episode, or nothing for the episode as a whole.
  moment?: { timestamp: number; description: string };
}

const around = (episodes: EpisodeSummary[], episodeNumber: number) => {
  const index = episodes.findIndex((episode) => episode.episodeNumber === episodeNumber);

  return episodes
    .map((episode, at) => ({ episode, distance: Math.abs(at - index) }))
    .filter(({ distance }) => distance > 0)
    .toSorted((a, b) => a.distance - b.distance)
    .map(({ episode }) => episode);
};

const SuggestionLink = ({ episode, moment }: Suggestion) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: String(formatEpisodeNumber(episode.episodeNumber)) }}
    state={() => playFrom(episode.episodeNumber, moment?.timestamp)}
    className="press grid grid-cols-[124px_1fr] items-center gap-3.5 rounded-[14px] p-2.5 hover:bg-white/11"
  >
    <Thumbnail episodeNumber={episode.episodeNumber} videoId={episode.videoId} />
    <span className="min-w-0">
      <span className="line-clamp-2 text-[15px]/[1.3] font-medium">
        {moment?.description ?? displayTitle(episode.title)}
      </span>
      <span className="mt-1 flex gap-2.5 text-[13.5px] text-secondary tabular-nums">
        <span className="truncate">{moment ? displayTitle(episode.title) : formatShortDate(episode.uploadDate)}</span>
        <span className="ml-auto shrink-0">
          {moment ? formatTimestamp(moment.timestamp) : formatDuration(episode.lengthSeconds)}
        </span>
      </span>
    </span>
  </Link>
);

interface RelatedMomentsProps {
  episodeNumber: number;
  // The moment now playing, if one is.
  moment: PkaEvent | undefined;
  // Hidden, because a wide panel needs the room.
  away?: boolean;
  // At the end of the moments' card on a phone, rather than under the video.
  inPanel?: boolean;
}

/**
 * What to watch next: other episodes where the playing moment's subject came
 * up, topped up with neighbouring episodes so there are always the same number.
 */
export const RelatedMoments = ({ episodeNumber, moment, away = false, inPanel = false }: RelatedMomentsProps) => {
  const { data: related = [] } = useQuery(relatedQuery(episodeNumber, moment?.timestamp));
  const { data: episodes = [] } = useQuery(allEpisodesQuery);
  const listed = new Set(related.map((item) => item.episode.episodeNumber));
  const suggestions: Suggestion[] = [
    ...related.map((item) => ({ episode: item.episode, moment: item })),
    ...around(episodes, episodeNumber)
      .filter((episode) => !listed.has(episode.episodeNumber))
      .slice(0, Math.max(0, COUNT - related.length))
      .map((episode) => ({ episode })),
  ];

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <section
      data-away={away || undefined}
      inert={away}
      className={`${inPanel ? "panel-related" : "stage-related"} @container`}
    >
      <h2 className="mb-2 px-2.5 text-[20px] font-semibold tracking-[-0.03em]">
        {related.length > 0 ? "In other episodes" : "More episodes"}
      </h2>
      {/* Keyed by what it shows, so the list fades as playback moves on to
          a moment with different matches, instead of snapping. */}
      <div
        key={suggestions.map((item) => `${item.episode.episodeNumber}-${item.moment?.timestamp ?? ""}`).join("|")}
        className="grid animate-fade-in gap-1 @min-[600px]:grid-cols-2 @min-[1080px]:grid-cols-3"
      >
        {suggestions.map((item) => (
          <SuggestionLink
            key={`${item.episode.episodeNumber}-${item.moment?.timestamp ?? ""}`}
            episode={item.episode}
            moment={item.moment}
          />
        ))}
      </div>
    </section>
  );
};
