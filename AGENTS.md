# Repository Guidelines

## Project Structure & Module Organization

The React + Vite app lives under `src`, organised by feature rather than by file type:

| Folder    | Holds                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------- |
| `routes/` | TanStack Router route files; `routeTree.gen.ts` is generated — never edit it                              |
| `player/` | The YouTube iframe, owned by `controller`; `watchHistory` keeps positions and recent episodes             |
| `stage/`  | The one screen: the video, the panel beside it, and the light the video throws on the page                |
| `watch/`  | An episode's moments, its title and controls, and the same talk in other episodes                         |
| `search/` | The header search field and its panel: results for `?q=`                                                  |
| `browse/` | What to continue watching, then every episode by year (`?browse=true` over an episode; `/` always has it) |
| `about/`  | About & privacy: what the site stores, and the notices YouTube's API terms require                        |
| `ui/`     | Shared presentation: header, wordmark, thumbnail, highlight, loaders, error page                          |
| `lib/`    | Non-visual shared code: API client, query options, formatters, small hooks                                |

Home and `/watch/$episodeId` share one layout route, `_stage`, which keeps one player mounted while everything around it changes: taking the iframe out of the page ends the video. Search and the episode list are root search params (`lib/panels`), not routes: they change what the panel beside the video shows, and the video plays on. Results have the width while they are looked through; playing one leaves them open, moved over beside the video (`useStageShape`) with the episode's own moments on a second tab. While a list has the panel, the whole timeline is under the video (`watch/Timeline`), and the list opens out of the moments and shrinks back into them (`stage/panelSwap`): animate only transform and opacity there, or it leaves the graphics card. Nothing animated from a script there may have a CSS transition or animation of its own: Safari stops ours, and the panel stays blank (`e2e/safari.e2e.ts`). Only the episode cards near the screen exist (`browse/useWindow`); every row is the same height, so find one by its place (`lib/wall`), not by its element. Never turn either into a route of its own, and never cover, pause or remount the video for one.

Only `player/controller` touches the YouTube player: ask it (`request`, `seek`), never hold the iframe or trust a command to have landed. A navigation that asks the watch page for something — start at a moment — carries it in that history entry's state via `lib/intents`, scoped to its episode and acted on once. Never route such a request through global state: it outlives a cancelled navigation and fires on the next visit.

Assume the connection is slow, or gone. Nothing animates until what it is about has arrived (`lib/opening` fetches a picked episode first; the player is then transparent, the episode's colours and a pulse of light behind it, and fades in once it has the video), and something that fails leaves the video playing under a `ui/Notice` that retries when `lib/connection` says it is back.

Feature folders own their own state and hooks; anything imported by two features belongs in `lib/` or `ui/`. Static assets live in `public/`, production bundles in `dist/`.

## Build, Test, and Development Commands

The toolchain is [Vite+](https://viteplus.dev/guide/): one `vp` command, configured by `vite.config.ts` alone — its `lint`, `fmt` and `test` blocks are the Oxlint, Oxfmt and Vitest config, so never add an `.oxlintrc.json`, `.oxfmtrc.json` or `vitest.config.ts`. It runs on the Node in `.node-version` with the pnpm in `package.json`'s `packageManager`.

Install with `vp install`. `vp dev` starts Vite on port 5678, `vp run serve` gives a production-like preview. `vp check` checks formatting (oxfmt, 120 columns), lints (oxlint, type-aware) and typechecks (tsrs, TypeScript 7) in one pass; `vp check --fix` formats and fixes what it can. Test with `vp test` (Vitest; tests sit beside their source as `*.test.ts` and import from `vite-plus/test`). Import Vite's own APIs from `vite-plus`, not `vite`.

Add or upgrade dependencies with `vp add` and `vp update`; pnpm refuses any release under seven days old (`pnpm-workspace.yaml`). Upgrade Vite+ itself with `vp migrate`, which moves the versions it pins together.

Browser tests run with `vp run test:e2e`: Playwright drives the production build in Chromium at desktop and phone sizes (`e2e/*.e2e.ts`, typechecked with the rest by `vp check`; run `vp exec playwright install chromium` once first). The API and YouTube are faked inside each test (`e2e/archive.ts`, `e2e/fixtures.ts`), so nothing else needs to be running and no request leaves the machine. To check an animation, sample it on every frame with `e2e/frames.ts`. A bug in how the app behaves, rather than what it computes, gets a browser test, and that test must fail with the fix removed before it counts.

The site's security headers, Content-Security-Policy included, live in `security-headers.conf`: nginx includes it in every `location`, and `vp preview` sends the same headers, so the browser tests run under the policy and fail on anything it blocks — except YouTube's player iframe, which the faked player never creates, so its `frame-src` is checked only on the live site. Anything new the page loads from elsewhere goes in the policy first.

**Measure performance against `vp run serve`, never `vp dev`.** React's development build instruments prop diffs, which makes large lists (search holds ~35k rows) look far slower than they ship.

## Coding Style & Naming Conventions

TypeScript with strict typing and 2-space indentation. Components and hooks use PascalCase and camelCase filenames respectively (`MomentsRail.tsx`, `useWatchState.ts`); prefer named exports. Import order is enforced: side-effect, namespace, multi-member, then single-member, alphabetically within each group. Tailwind utilities drive styling; use the `@` alias for cross-feature imports.

### Design system

Tokens, breakpoints and the page's own measurements live in `src/styles.css`. What utilities can't say is in `src/styles/`, one file per area of the page, with each rule's `@variant mobile` inside it. The stage's measurements are in `styles/stage.css`: every length follows from which panel is showing (`.stage[data-panel]`, and `[data-wide]` when a list has the width). The page is near black, lit by the current video's picture; surfaces are sheets of white at low opacity (`glass`), and solid white marks only what is playing or picked. YouTube's terms allow nothing over the player, and no player under 200px either way.

The logo is `ui/Wordmark`; `public/favicon.svg` and the PNG icons are the same mark, so change them together. Two rules bite often:

- **Leading:** `body` sets `line-height: normal`. Use arbitrary sizes (`text-[14px]`) which inherit it, not `text-sm`/`text-xs`, which pair their own leading.
- **Box sizing:** Tailwind boxes are border-box, so a "56px cell plus a hairline" is `h-[57px]`.

Breakpoints are the custom `desktop:`/`mobile:` variants, not Tailwind's widths: the panel sits beside the video wherever there is width _and_ height for both, so laptops, tablets and phones on their side, and an unfolded foldable all get it; phones and tablets held upright get the stacked layout, with the video across the top. Beside, panels scroll on their own; stacked, the page does, except for an episode's moments, which scroll inside their card (`momentsScrollerOf`). The video never scrolls away. JavaScript that cares asks `lib/layout`, which repeats the variants' media query: change the two together. Icons go without a label only when everyone knows them (search, close, copy link) or there is no room, and keep an accessible name.

### Lint

oxlint runs the categories that find bugs, slow code and code that is hard to follow (correctness, suspicious, pedantic, perf), type-aware and with the React, jsx-a11y, import and promise plugins. Rules of style are listed one by one in the `lint` block of `vite.config.ts`: add one there when it makes the code better, not to have it all. Fix what it reports. When a rule is wrong for one line — say, an effect dependency that only exists to re-run it — suppress that rule on that line and say why in the comment above; unused suppressions fail the lint.

## Commit & Pull Request Guidelines

Commits use short, imperative subjects (e.g. "Fix spinner") scoped to a single concern. CI runs `vp check`, the tests, the build, the browser tests and a Docker image build on every PR; run them locally before pushing, attach screenshots for UI diffs, and cross-link relevant issues. Never link an AI coding session (a `claude.ai/code/session_…` URL or a `Claude-Session:` trailer) in commit messages, PR descriptions or comments: the repository is public.
