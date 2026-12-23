import { Outlet, useChildMatches, useMatch, useRouter } from "@tanstack/react-router";
import { episodeKey, episodeQuery } from "@/lib/queries";
import { useEffect, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Stage } from "./Stage";
import { openFailure } from "@/lib/opening";

interface Shown {
  episodeId: string;
  home: boolean;
  timestamp: unknown;
}

const EpisodeStage = ({ episodeId, home, timestamp }: Shown) => {
  // Loaded by the route before it was shown.
  const { data } = useSuspenseQuery(episodeQuery(episodeId));

  return <Stage episode={data} home={home} urlTimestamp={timestamp} />;
};

/**
 * The stage with the episode of whichever page is open: home's, or its own.
 * One that doesn't load leaves the last one up, still playing.
 */
export const StageScreen = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const failed = useChildMatches({ select: (matches) => matches.find((match) => match.status === "error") });
  const home = useMatch({ from: "/_stage/", shouldThrow: false });
  const watch = useMatch({ from: "/_stage/watch/$episodeId", shouldThrow: false });
  const episodeId = watch?.params.episodeId ?? home?.loaderData?.episodeId;
  const loaded =
    failed === undefined && episodeId !== undefined && queryClient.getQueryData(episodeKey(episodeId)) !== undefined;
  const wanted: Shown | null = loaded
    ? { episodeId, home: watch === undefined, timestamp: watch?.search.timestamp }
    : null;
  const [last, setLast] = useState(wanted);

  if (
    wanted &&
    (wanted.episodeId !== last?.episodeId || wanted.home !== last.home || wanted.timestamp !== last.timestamp)
  ) {
    setLast(wanted);
  }

  const shown = wanted ?? last;
  const kept = shown !== null;
  const error: unknown = failed?.error;
  const isFailed = failed !== undefined;

  useEffect(() => {
    if (isFailed && kept) {
      openFailure.set({
        error,
        retry: async () => {
          openFailure.set(null);
          await router.invalidate();
        },
      });
    }
  }, [isFailed, error, kept, router]);

  // The page's own error, in place of a stage with nothing to show.
  return shown ? (
    <EpisodeStage episodeId={shown.episodeId} home={shown.home} timestamp={shown.timestamp} />
  ) : (
    <Outlet />
  );
};
