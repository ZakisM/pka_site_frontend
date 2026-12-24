import { HTTPError, isMissing, isUnreachable } from "@/lib/api";
import { Link } from "@tanstack/react-router";

// The API answered with an error, or nothing useful came back: usually the
// backend is down and the SPA fallback HTML came back instead of JSON.
const isApiUnreachable = (error: Error) => error instanceof HTTPError || isUnreachable(error);

const actionStyles =
  "press glass flex h-11 cursor-pointer items-center rounded-full px-5 font-medium hover:bg-white/20";

// Router errors are typed unknown: anything can be thrown.
export const ErrorPage = ({ error: thrown }: { error: unknown }) => {
  const error = thrown instanceof Error ? thrown : new Error(String(thrown));

  const missing = isMissing(error);
  const unreachable = isApiUnreachable(error);
  const failure = unreachable
    ? "We couldn't reach the PKA Index API. It might be down — try again in a moment."
    : error.message || "An unexpected error occurred.";

  return (
    <div className="flex min-h-[calc(100dvh-var(--header-h)-120px)] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-[32px]/[1.1] font-semibold tracking-[-0.04em] text-balance">
        {missing ? "That episode isn’t in the index" : "Something went wrong"}
      </h1>
      <p className="max-w-[520px] pt-3.5 text-[16px]/[1.5] text-secondary">
        {missing ? "The link may be mistyped, or point to an episode that has been removed." : failure}
      </p>
      <div className="flex gap-2.5 pt-[22px]">
        {!missing && (
          <button type="button" className={actionStyles} onClick={() => globalThis.location.reload()}>
            Try again
          </button>
        )}
        <Link className={actionStyles} to="/" search={{}}>
          All episodes
        </Link>
      </div>
      {!missing && error instanceof HTTPError && (
        <p className="max-w-[520px] pt-5 text-[13px] text-muted">{error.message}</p>
      )}
    </div>
  );
};
