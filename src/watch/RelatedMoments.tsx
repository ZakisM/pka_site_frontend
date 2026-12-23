import { formatEpisodeNumber, formatTimestamp } from "@/lib/time";
import { Link } from "@tanstack/react-router";
import type { PkaEvent } from "@/lib/api";
import { Thumbnail } from "@/ui/Thumbnail";
import { displayTitle } from "@/lib/titles";
import { playFrom } from "@/lib/intents";
import { relatedQuery } from "@/lib/queries";
import { useQuery } from "@tanstack/react-query";

interface RelatedMomentsProps {
  episodeNumber: number;
  // The moment now playing, if one is.
  moment: PkaEvent | undefined;
}

/**
 * The moment now playing, everywhere else it came up: other episodes' moments
 * about the same subject, each opening that episode at that point. Nothing at
 * all when nothing elsewhere is close enough.
 */
export const RelatedMoments = ({ episodeNumber, moment }: RelatedMomentsProps) => {
  const { data: related } = useQuery(relatedQuery(episodeNumber, moment?.timestamp));

  if (!related || related.length === 0) {
    return null;
  }

  return (
    <section className="stage-related">
      <h2 className="mb-2 px-2.5 text-[20px] font-semibold tracking-[-0.03em]">In other episodes</h2>
      {/* Keyed by what it shows, so the list fades as playback moves on to
          a moment with different matches, instead of snapping. */}
      <div
        key={related.map((item) => `${item.episode.episodeNumber}-${item.timestamp}`).join("|")}
        className="grid animate-fade-in gap-1 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3"
      >
        {related.map((item) => (
          <Link
            key={`${item.episode.episodeNumber}-${item.timestamp}`}
            to="/watch/$episodeId"
            params={{ episodeId: String(formatEpisodeNumber(item.episode.episodeNumber)) }}
            state={() => playFrom(item.episode.episodeNumber, item.timestamp)}
            className="press grid grid-cols-[124px_1fr] items-center gap-3.5 rounded-[14px] p-2.5 hover:bg-white/11"
          >
            <Thumbnail episodeNumber={item.episode.episodeNumber} videoId={item.episode.videoId} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-[15px]/[1.3] font-medium">{item.description}</span>
              <span className="mt-1 flex gap-2.5 text-[13.5px] text-secondary tabular-nums">
                <span className="truncate">{displayTitle(item.episode.title)}</span>
                <span className="ml-auto shrink-0">{formatTimestamp(item.timestamp)}</span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};
