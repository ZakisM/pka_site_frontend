import { createFileRoute, redirect } from "@tanstack/react-router";
import { episodeQuery, resolveEpisode } from "@/lib/queries";
import { HTTPError } from "@/lib/api";
import type { QueryClient } from "@tanstack/react-query";
import { lastEpisode } from "@/player/watchHistory";
import { loadYouTubeApi } from "@/lib/youtube";

// The episode opened last, or the newest: on a first visit, and if the last
// one has since left the index.
const homeEpisode = async (queryClient: QueryClient) => {
  const last = lastEpisode();

  if (last !== undefined) {
    try {
      await queryClient.query({ ...episodeQuery(String(last)), staleTime: "static" });

      return String(last);
    } catch (error) {
      if (!(error instanceof HTTPError && error.response.status === 404)) {
        throw error;
      }
    }
  }

  return resolveEpisode(queryClient, "latest", true);
};

export const Route = createFileRoute("/_stage/")({
  // Nothing watched yet, so nothing to go back to: every episode, to pick from.
  beforeLoad: ({ search }) => {
    if (lastEpisode() === undefined && search.browse === undefined && search.q === undefined) {
      throw redirect({ to: "/", search: { browse: true }, replace: true });
    }
  },
  loader: async ({ context }) => {
    void loadYouTubeApi();

    return { episodeId: await homeEpisode(context.queryClient) };
  },
  // Chosen once per visit: opening a panel here runs the loader again, and it
  // must not swap the episode. Leaving forgets it, as another may be last by then.
  staleTime: Infinity,
  gcTime: 0,
});
