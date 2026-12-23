import { allEpisodesQuery, sampleMomentsQuery } from "@/lib/queries";
import { formatEpisodeNumber, formatTimestamp, yearOf } from "@/lib/time";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { Thumbnail } from "@/ui/Thumbnail";
import { displayTitle } from "@/lib/titles";
import { playFrom } from "@/lib/intents";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

// A few random moments with their episodes; the same one twice is shown once.
const useSamples = () => {
  const { data: episodes } = useQuery(allEpisodesQuery);
  const { data: events } = useQuery(sampleMomentsQuery);
  const samples = useMemo(() => {
    const byNumber = new Map((episodes ?? []).map((episode) => [episode.episodeNumber, episode]));
    const found = new Map((events ?? []).map((event) => [`${event.episodeNumber}-${event.timestamp}`, event] as const));

    return [...found].flatMap(([key, event]) => {
      const episode = byNumber.get(event.episodeNumber);

      return episode ? [{ key, event, episode }] : [];
    });
  }, [episodes, events]);

  return { episodes, samples };
};

// All three only where the panel beside the video is tall enough for them.
const LAST = "desktop:[@media(max-height:820px)]:hidden";

/** For someone who hasn't watched anything here yet: what this is, and three ways in. */
export const Welcome = ({ newest }: { newest: number }) => {
  const { episodes, samples } = useSamples();
  const first = episodes?.at(-1);
  const extent = episodes && first ? `${episodes.length} episodes since ${yearOf(first.uploadDate)}` : "Every episode";

  return (
    <div className="panel-scroll panel-in flex flex-col px-4 pt-6.5 pb-4 mobile:px-1.5 mobile:pt-6">
      <h2 className="px-2.5 text-[clamp(25px,2.35vw,34px)]/[1.07] font-semibold tracking-[-0.04em] text-balance mobile:text-[32px]/[1.07]">
        Every PKA episode. <span className="text-muted">Every moment in it.</span>
      </h2>
      <p className="px-2.5 pt-3 text-[16px]/[1.4] text-balance text-secondary">
        {extent}, broken down by what they talked about. Search for anything, or press play.
      </p>
      <Link
        to="/watch/$episodeId"
        params={{ episodeId: String(formatEpisodeNumber(newest)) }}
        state={() => playFrom(newest, 0)}
        className="press mx-2.5 mt-5 flex h-13 shrink-0 items-center justify-center gap-2.5 rounded-2xl bg-white text-[16.5px] font-semibold tracking-[-0.015em] text-on-white hover:bg-[#e9e9ec]"
      >
        <Play aria-hidden className="size-4 fill-current" />
        Play the newest episode
      </Link>
      {samples.length > 0 && (
        <div className="mt-auto pt-5.5">
          <p className="px-2.5 pb-1.5 text-secondary">Or drop into a moment</p>
          {samples.map(({ key, event, episode }, index) => (
            <Link
              key={key}
              to="/watch/$episodeId"
              params={{ episodeId: String(formatEpisodeNumber(event.episodeNumber)) }}
              state={() => playFrom(event.episodeNumber, event.timestamp)}
              className={`press grid w-full grid-cols-[92px_1fr] items-center gap-3.5 rounded-xl px-2.5 py-1.5 hover:bg-white/11 ${index === 2 ? LAST : ""}`}
            >
              <Thumbnail episodeNumber={episode.episodeNumber} videoId={episode.videoId} />
              <span className="min-w-0">
                <span className="line-clamp-2 text-[15.5px]/[1.25] font-semibold tracking-[-0.018em]">
                  {event.description}
                </span>
                <span className="mt-0.5 flex gap-3 text-[13.5px] text-secondary tabular-nums">
                  <span className="truncate">{displayTitle(episode.title)}</span>
                  <span className="ml-auto shrink-0">{formatTimestamp(event.timestamp)}</span>
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
