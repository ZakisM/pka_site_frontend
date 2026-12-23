import { useNavigate } from "@tanstack/react-router";

const EXAMPLES = ["Airports", "Bears", "Ghosts", "First date", "Pizza", "Harley"];

/** What can be searched, for a box that was clicked into and is still empty. */
export const SearchHint = () => {
  const navigate = useNavigate();

  return (
    <div className="px-3.5 mobile:px-2 mobile:pt-2">
      <p className="text-[23px]/[1.15] font-semibold tracking-[-0.03em] text-balance">
        Find an episode, <span className="text-muted">or the moment they talked about it.</span>
      </p>
      <p className="pt-5 text-secondary">Every title and every moment. Try one of these:</p>
      <div className="flex flex-wrap gap-2 pt-3">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="press h-10 cursor-pointer rounded-full bg-white/11 px-4 font-medium hover:bg-white/21"
            onClick={() => {
              void navigate({
                to: ".",
                search: (previous) => ({ ...previous, q: example }),
                resetScroll: false,
                state: (previous) => ({ ...previous, searchOverlay: true }),
              });
            }}
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
};
