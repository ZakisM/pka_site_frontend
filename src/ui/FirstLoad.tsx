import { ScanBar } from "./Loaders";
import { StageSkeleton } from "@/stage/StageSkeleton";
import { Wordmark } from "./Wordmark";
import { useRouterState } from "@tanstack/react-router";

const panelFor = (pathname: string, { q, browse }: { q?: unknown; browse?: unknown }) => {
  if (q !== undefined) {
    return "search";
  }

  return browse === true || pathname === "/" ? "browse" : "moments";
};

/**
 * What there is to see until the first page is ready: the router renders
 * nothing at all before then, its root included. The page's own shape, so it
 * fills in rather than appears.
 */
export const FirstLoad = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const started = useRouterState({
    select: (state) => state.resolvedLocation !== undefined || state.matches.length > 0,
  });
  const { pathname, search } = useRouterState({ select: (state) => state.location });

  return (
    <>
      {!started && (
        <div aria-busy="true">
          <header className="app-header">
            <Wordmark />
            <div className="search-field" />
          </header>
          <div className="fixed inset-x-0 top-0 z-50">
            <ScanBar />
          </div>
          {pathname !== "/about" && <StageSkeleton panel={panelFor(pathname, search)} />}
        </div>
      )}
      {children}
    </>
  );
};
