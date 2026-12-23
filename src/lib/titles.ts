import { formatEpisodeNumber } from "./time";

/** An episode's title as it is on YouTube, less any stray spacing. */
export const displayTitle = (raw: string) => raw.replaceAll(/\s+/gu, " ").trim();

/**
 * The episode's number, for beside its title, unless the title says it. Nearly
 * all do ("PKA 825 W/ Harley: Redemption Of Wings", "Painkiller Already 45"),
 * and twice in two lines reads as a mistake.
 */
export const numberBeside = (title: string, episodeNumber: number) => {
  const number = String(formatEpisodeNumber(episodeNumber));

  return title.split(/[^\d.]+/u).some((part) => part.replace(/\.$/u, "") === number) ? undefined : `PKA ${number}`;
};
