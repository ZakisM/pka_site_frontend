import { EpisodeCardSkeleton } from "@/browse/EpisodeCard";
import { Skeleton } from "@/ui/Loaders";

// Uneven widths so a column of rows does not read as a pattern.
const ROWS = ["58%", "74%", "49%", "82%", "61%", "70%", "44%", "77%", "66%", "53%"];
const CARDS = Array.from({ length: 12 }, (_, index) => index);

const RowsSkeleton = () => (
  <div className="panel-scroll flex flex-col gap-1 p-3.5">
    {ROWS.map((width, index) => (
      <div key={width} className="flex h-10 items-center justify-between px-2">
        <Skeleton className="h-3.5 rounded" style={{ width }} delay={index * 0.08} />
        <Skeleton className="h-3 w-9 rounded" soft delay={index * 0.08} />
      </div>
    ))}
  </div>
);

/**
 * The stage's shape while the first episode loads: the video and whichever
 * panel is opening hold their real positions, so nothing moves when they land.
 */
export const StageSkeleton = ({ panel }: { panel: "moments" | "browse" | "search" }) => (
  <div className="stage-box">
    <main className="stage" data-panel={panel} data-wide={panel === "moments" ? undefined : true}>
      <div className="stage-video">
        <div className="stage-frame" />
      </div>
      {/* The utilities go inside: on the bar they would win over it being hidden. */}
      <div className="stage-bar">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-[min(420px,80%)] rounded-lg" />
          <Skeleton className="h-4 w-56 max-w-full rounded-md" soft delay={0.08} />
        </div>
      </div>
      <div className="stage-panel">
        <span aria-hidden className="panel-glass glass" />
        <div className="panel-clip">
          <div className="panel-slide">
            {panel === "browse" ? (
              <div className="panel-scroll panel-browse" data-shown>
                <div className="episode-wall pt-20">
                  {CARDS.map((key) => (
                    <EpisodeCardSkeleton key={key} />
                  ))}
                </div>
              </div>
            ) : (
              <RowsSkeleton />
            )}
          </div>
        </div>
      </div>
    </main>
  </div>
);
