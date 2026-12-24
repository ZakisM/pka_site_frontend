import { Outlet, createRootRouteWithContext, useRouterState } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import { AppHeader } from "@/ui/AppHeader";
import { AppTabs } from "@/ui/AppTabs";
import { Notice } from "@/ui/Notice";
import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ScanBar } from "@/ui/Loaders";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { fadeIn } from "@/lib/motion";
import { opening } from "@/lib/opening";
import { useStore } from "@/lib/store";

const RootComponent = () => {
  // Status, not isLoading or isTransitioning — those stay false for the whole
  // pending window, so the bar would never appear.
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const fetching = useStore(opening) !== null;
  // The page under the root: the stage, whichever episode it shows, or About.
  const pageId = useRouterState({ select: (state) => state.matches[1]?.routeId });

  const pageRef = useRef<HTMLDivElement | null>(null);
  const shownPageRef = useRef(pageId);

  // The stage and About fade into each other. Not one episode into the next:
  // that is the same page, and the player stays put while its video swaps.
  useLayoutEffect(() => {
    if (shownPageRef.current !== pageId) {
      shownPageRef.current = pageId;
      fadeIn(pageRef.current);
    }
  }, [pageId]);

  return (
    <>
      <AppHeader />
      <div className="fixed inset-x-0 top-0 z-50">{(pending || fetching) && <ScanBar />}</div>
      <div ref={pageRef}>
        <Outlet />
      </div>
      <AppTabs />
      <Notice />
      <ReactQueryDevtools buttonPosition="bottom-left" />
      <TanStackRouterDevtools position="bottom-right" />
    </>
  );
};

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
  // Search and the episode list belong to every page: they open beside
  // whichever episode is playing (lib/panels).
  // The router JSON-parses unquoted values, so a hand-written ?q=2024 arrives
  // as a number: read it back as the text it was.
  validateSearch: (search: Record<string, unknown>): { q?: string; browse?: true } => {
    const { q, browse } = search;
    const text = typeof q === "string" || typeof q === "number" || typeof q === "boolean" ? String(q).trim() : "";

    return { q: text || undefined, browse: browse === true ? true : undefined };
  },
});
