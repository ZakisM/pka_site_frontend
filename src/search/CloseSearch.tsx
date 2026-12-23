import { X } from "lucide-react";
import { useCloseSearch } from "@/lib/panels";

/** The way back to the episode, on the results themselves. */
export const CloseSearch = ({ compact = false }: { compact?: boolean }) => (
  <button
    type="button"
    aria-label="Close search"
    title="Close search"
    className={`press flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white/8 font-medium text-ink hover:bg-white/16 mobile:hidden ${compact ? "w-10" : "pr-4 pl-3 @max-[640px]/results:w-10 @max-[640px]/results:px-0 @max-[460px]/results:hidden"}`}
    onClick={useCloseSearch()}
  >
    <X aria-hidden className="size-4" />
    {!compact && <span className="@max-[640px]/results:hidden">Close search</span>}
  </button>
);
