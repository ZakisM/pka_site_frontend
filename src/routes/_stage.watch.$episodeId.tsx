import { createFileRoute, redirect } from "@tanstack/react-router";
import { episodeQuery, randomEventQuery, resolveEpisode } from "@/lib/queries";
import { loadYouTubeApi } from "@/lib/youtube";
import { playFrom } from "@/lib/intents";

// No component: the stage (stage/StageScreen) shows whichever episode this is.
export const Route = createFileRoute("/_stage/watch/$episodeId")({
  // ?timestamp is an entry point for shared links only; the app never writes
  // it back, so nothing else needs to be in the URL.
  validateSearch: (search: Record<string, unknown>): { timestamp?: number } => search,
  loader: async ({ context, params }) => {
    const { episodeId } = params;

    // Fetched alongside the episode rather than after it renders: the player
    // can't start until YouTube's script is in. Once per page; a no-op after.
    void loadYouTubeApi();

    // The aliases resolve to a real episode number, then redirect so the URL
    // is always shareable. Its data is cached under that number by then, so
    // the redirected route loads without a second request.
    if (episodeId === "latest" || episodeId === "random") {
      throw redirect({
        to: "/watch/$episodeId",
        params: { episodeId: await resolveEpisode(context.queryClient, episodeId, true) },
      });
    }

    if (episodeId === "random-event") {
      const event = await context.queryClient.query(randomEventQuery);
      const resolved = await resolveEpisode(context.queryClient, String(event.episodeNumber), false);

      // The position travels with the redirect, so the URL stays clean.
      throw redirect({
        to: "/watch/$episodeId",
        params: { episodeId: resolved },
        state: playFrom(Number(resolved), event.timestamp),
      });
    }

    // Cached data is used as it is; only a missing episode is fetched.
    await context.queryClient.query({ ...episodeQuery(episodeId), staleTime: "static" });
  },
});
