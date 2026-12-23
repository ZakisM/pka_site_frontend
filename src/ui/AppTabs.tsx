import { EpisodesButton, RandomEpisodeLink, RandomMomentLink } from "./BrowseButtons";

/** The header's buttons in reach of a thumb, where the header has no room. */
export const AppTabs = () => (
  <nav aria-label="Browse" className="app-tabs desktop:hidden">
    <EpisodesButton className="tab-button" />
    <RandomEpisodeLink className="tab-button" />
    <RandomMomentLink className="tab-button" />
  </nav>
);
