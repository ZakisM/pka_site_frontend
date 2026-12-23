import { Outlet, useChildMatches, useMatch } from "@tanstack/react-router";
import { Stage } from "./Stage";
import { episodeQuery } from "@/lib/queries";
import { useSuspenseQuery } from "@tanstack/react-query";

const EpisodeStage = ({ episodeId, home, timestamp }: { episodeId: string; home: boolean; timestamp: unknown }) => {
  // Loaded by the route before it was shown.
  const { data } = useSuspenseQuery(episodeQuery(episodeId));

  return <Stage episode={data} home={home} urlTimestamp={timestamp} />;
};

/** The stage with the episode of whichever page is open: home's, or its own. */
export const StageScreen = () => {
  const failed = useChildMatches({ select: (matches) => matches.some((match) => match.status === "error") });
  const home = useMatch({ from: "/_stage/", shouldThrow: false });
  const watch = useMatch({ from: "/_stage/watch/$episodeId", shouldThrow: false });
  const episodeId = watch?.params.episodeId ?? home?.loaderData?.episodeId;

  // The page's own error, in place of a stage with nothing to show.
  if (failed || episodeId === undefined) {
    return <Outlet />;
  }

  return <EpisodeStage episodeId={episodeId} home={watch === undefined} timestamp={watch?.search.timestamp} />;
};
