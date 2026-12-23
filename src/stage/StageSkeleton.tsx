import { Skeleton } from "@/ui/Loaders";

// Uneven widths so a column of rows does not read as a pattern.
const ROWS = ["58%", "74%", "49%", "82%", "61%", "70%", "44%", "77%", "66%", "53%"];

/**
 * The stage's shape while the first episode loads: video, title and moments
 * all hold their real positions, so nothing moves when they land.
 */
export const StageSkeleton = () => (
  <div className="stage-box">
    <main className="stage" data-panel="moments">
      <div className="stage-video">
        <div className="stage-frame" />
      </div>
      <div className="stage-bar flex flex-col gap-3">
        <Skeleton className="h-9 w-[min(420px,80%)] rounded-lg" />
        <Skeleton className="h-4 w-56 rounded-md" soft delay={0.08} />
      </div>
      <div className="stage-panel">
        <div className="panel-scroll flex flex-col gap-1 p-3.5">
          {ROWS.map((width, index) => (
            <div key={width} className="flex h-10 items-center justify-between px-2">
              <Skeleton className="h-3.5 rounded" style={{ width }} delay={index * 0.08} />
              <Skeleton className="h-3 w-9 rounded" soft delay={index * 0.08} />
            </div>
          ))}
        </div>
      </div>
    </main>
  </div>
);
