import { HTTPError } from "@/lib/api";
import { openFailure } from "@/lib/opening";
import { reconnections } from "@/lib/connection";
import { useEffect } from "react";
import { useLinger } from "@/lib/useLinger";
import { useRouter } from "@tanstack/react-router";
import { useStore } from "@/lib/store";

const buttonStyles = "press h-9 shrink-0 cursor-pointer rounded-[10px] px-3 font-medium";

// The length of its fade-out (.notice in styles.css).
const LEAVES_MS = 180;

const isMissing = (error: unknown) => error instanceof HTTPError && [400, 404].includes(error.response.status);

/**
 * Says that something picked didn't load, out of the way of the video that is
 * still playing. It tries again by itself when the connection returns.
 */
export const Notice = () => {
  const current = useStore(openFailure) ?? undefined;
  const failure = useLinger(current, LEAVES_MS);
  const router = useRouter();

  useEffect(
    () =>
      reconnections.subscribe(() => {
        void openFailure.get()?.retry();
      }),
    [],
  );
  // The viewer has moved on, so the failure no longer matters.
  useEffect(() => router.subscribe("onBeforeNavigate", () => openFailure.set(null)), [router]);

  const missing = isMissing(failure?.error);

  // Announced as it appears.
  return (
    failure && (
      <div role="alert" className="notice" data-gone={current ? undefined : true} inert={!current}>
        <div className="notice-card animate-fade-in">
          <p className="min-w-0 flex-1 text-[15px]/[1.35]">
            {missing ? "That episode isn’t in the index." : "That didn’t load. Check your connection."}
          </p>
          {!missing && (
            <button
              type="button"
              className={`${buttonStyles} bg-white text-on-white`}
              onClick={() => {
                void failure.retry();
              }}
            >
              Try again
            </button>
          )}
          <button
            type="button"
            className={`${buttonStyles} text-secondary hover:bg-white/11 hover:text-ink`}
            onClick={() => openFailure.set(null)}
          >
            Dismiss
          </button>
        </div>
      </div>
    )
  );
};
