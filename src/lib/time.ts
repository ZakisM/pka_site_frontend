// Every timecode in the UI is tabular-nums, so these stay fixed-width.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A position in a video: mm:ss until the hour mark, then h:mm:ss.
export const formatTimestamp = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const secs = Math.floor(seconds % 60);
  const mmss = `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return hours > 0 ? `${hours}:${mmss}` : mmss;
};

// A length rather than a position, rounded to what a glance needs: "2h 10m",
// "7m", "45s".
export const formatDuration = (seconds: number) => {
  // Minutes are rounded, so 59m 40s counts as an hour rather than "60m".
  if (seconds >= 3600 || Math.round(seconds / 60) >= 60) {
    const whole = Math.max(seconds, 3600);

    return `${Math.floor(whole / 3600)}h ${Math.floor((whole % 3600) / 60)}m`;
  }

  return seconds >= 60 ? `${Math.round(seconds / 60)}m` : `${Math.max(0, Math.floor(seconds))}s`;
};

// Hand-rolled rather than date-fns: grids and result lists format hundreds of
// these per page.
export const formatShortDate = (unixSeconds: number) => {
  const date = new Date(unixSeconds * 1000);

  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

// Where the year is already on screen.
export const formatDayMonth = (unixSeconds: number) => {
  const date = new Date(unixSeconds * 1000);

  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
};

// The episode number can be fractional for bonus episodes (280.5).
export const formatEpisodeNumber = (episodeNumber: number) => Number(episodeNumber.toFixed(1));

export const yearOf = (unixSeconds: number) => new Date(unixSeconds * 1000).getFullYear();

export const pluralise = (count: number, noun: string) =>
  `${count.toLocaleString("en-GB")} ${noun}${count === 1 ? "" : "s"}`;
