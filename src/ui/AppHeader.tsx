import { EpisodesButton, RandomEpisodeLink, RandomMomentLink } from "./BrowseButtons";
import { Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { SearchField } from "@/search/SearchField";
import { Wordmark } from "./Wordmark";
import { resetHome } from "@/lib/panels";

const NAV = "nav-button mobile:hidden";

/**
 * Wordmark and episodes, search in the middle, the random buttons. Stacked,
 * only the wordmark and search stay up here; AppTabs has the rest.
 */
export const AppHeader = () => (
  <header className="app-header">
    <div className="flex items-center gap-4 max-[899px]:gap-2.5 min-[1240px]:gap-4.5">
      <Link
        to="/"
        search={{}}
        aria-label="PKA Index home"
        className="press flex h-11 min-w-11 shrink-0 items-center rounded-lg"
        onClick={(event) => {
          // Left alone when it is opening a tab of its own.
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            resetHome();
          }
        }}
      >
        <Wordmark />
      </Link>
      <EpisodesButton className={NAV} />
    </div>
    <SearchField />
    <div className="flex items-center justify-end gap-1 desktop:-mr-3">
      <RandomEpisodeLink className={`${NAV} nav-compact`} />
      <RandomMomentLink className={`${NAV} nav-compact`} />
      {/* YouTube's API terms want the privacy notice reachable from every
          page; a footer would never be reached past the long lists. */}
      <Link
        to="/about"
        aria-label="About & privacy"
        title="About & privacy"
        className="press grid size-11 shrink-0 place-items-center rounded-[13px] text-secondary hover:bg-white/11 hover:text-ink mobile:-mr-3.5"
      >
        <Info className="size-4.5" />
      </Link>
    </div>
  </header>
);
