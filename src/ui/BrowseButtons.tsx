import { Dices, LayoutGrid, Shuffle } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { usePanel, useToggleBrowse } from "@/lib/panels";
import type { Random } from "@/lib/opening";
import { openRandom } from "@/lib/opening";
import { opensElsewhere } from "@/lib/events";
import { playFrom } from "@/lib/intents";
import { spinIcon } from "@/lib/motion";

// The same three in the header and, stacked, in the bar at the bottom.

export const EpisodesButton = ({ className }: { className: string }) => {
  const toggle = useToggleBrowse();

  return (
    <button
      type="button"
      aria-pressed={usePanel() === "browse"}
      className={className}
      title="All episodes"
      onClick={toggle}
    >
      <LayoutGrid aria-hidden />
      <span>All episodes</span>
    </button>
  );
};

/**
 * The links point at an alias that redirects to a random pick, so that they
 * work in a new tab. A plain click makes the pick first and opens that instead,
 * so the address is never the alias: a search added to it would pick again.
 */
const useOpenRandom = (kind: Random) => {
  const navigate = useNavigate();

  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (opensElsewhere(event)) {
      return;
    }

    event.preventDefault();
    spinIcon(event.currentTarget);
    void openRandom(kind, async ({ episodeId, timestamp }) =>
      navigate({
        to: "/watch/$episodeId",
        params: { episodeId },
        state: playFrom(Number(episodeId), timestamp),
      }),
    );
  };
};

export const RandomEpisodeLink = ({ className }: { className: string }) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: "random" }}
    title="Random episode"
    className={className}
    onClick={useOpenRandom("random")}
  >
    <Shuffle aria-hidden />
    <span>Random episode</span>
  </Link>
);

export const RandomMomentLink = ({ className }: { className: string }) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: "random-event" }}
    title="Random moment"
    className={className}
    onClick={useOpenRandom("random-event")}
  >
    <Dices aria-hidden />
    <span>Random moment</span>
  </Link>
);
