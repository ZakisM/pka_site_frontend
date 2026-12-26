import { EpisodesButton, RandomEpisodeLink, RandomMomentLink } from "./BrowseButtons";
import { resetHome, usePanel } from "@/lib/panels";
import { Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { SearchField } from "@/search/SearchField";
import { Wordmark } from "./Wordmark";
import { opensElsewhere } from "@/lib/events";

const NAV = "nav-button";

/**
 * Wordmark and episodes, search in the middle, the random buttons. Short of
 * room, all three are icons on the right (`nav-compact`). On a phone search is
 * one too, and opens over the others (`.search-field`).
 */
export const AppHeader = () => (
  <header className="app-header" data-searching={usePanel() === "search" || undefined}>
    <div className="flex items-center gap-4 max-[899px]:gap-2.5 min-[1240px]:gap-4.5">
      <Link
        to="/"
        search={{}}
        aria-label="PKA Index home"
        className="press flex h-11 min-w-11 shrink-0 items-center rounded-lg"
        onClick={(event) => {
          // Not when the click opens a new tab.
          if (!opensElsewhere(event)) {
            resetHome();
          }
        }}
      >
        <Wordmark />
      </Link>
      <EpisodesButton className={`${NAV} max-[900px]:hidden`} />
    </div>
    <SearchField />
    <div className="header-icons flex items-center justify-end gap-1 max-[600px]:gap-0 desktop:-mr-3">
      {/* With the other icons, where it is one too. */}
      <EpisodesButton className={`${NAV} nav-compact min-[900px]:hidden`} />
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
