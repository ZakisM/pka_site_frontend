import { reducedMotion } from "./motion";

/**
 * A picked episode's picture flying from its card to the player. Nothing may
 * be drawn over YouTube's player, so its frame is marked `data-landing`, which
 * hides the player (styles.css), until the picture has landed and gone.
 */
interface Flight {
  episodeNumber: number;
  image: string;
  from: DOMRect;
  at: number;
}

const DURATION_MS = 460;
// The episode took this long to load: its card is old news by now.
const EXPIRES_MS = 2500;

const pending: { flight: Flight | null } = { flight: null };

/** Called as a card is picked, while its picture is still on screen. */
export const takeOff = (episodeNumber: number, card: HTMLElement) => {
  const image = card.querySelector("img");

  pending.flight =
    image && !reducedMotion()
      ? { episodeNumber, image: image.currentSrc, from: image.getBoundingClientRect(), at: performance.now() }
      : null;
};

/** Called once the episode is on the page, before `frame` starts to move. */
export const land = (episodeNumber: number, frame: HTMLElement) => {
  const { flight } = pending;

  pending.flight = null;

  if (flight?.episodeNumber !== episodeNumber || performance.now() - flight.at > EXPIRES_MS) {
    return;
  }

  const { from } = flight;
  const to = frame.getBoundingClientRect();
  const picture = document.createElement("img");

  picture.src = flight.image;
  picture.alt = "";
  picture.className = "flight";
  picture.style.left = `${to.x}px`;
  picture.style.top = `${to.y}px`;
  picture.style.width = `${to.width}px`;
  picture.style.height = `${to.height}px`;
  document.body.append(picture);
  frame.dataset.landing = "";

  const finish = () => {
    picture.remove();
    delete frame.dataset.landing;
  };
  // By transform alone, which no layout has to follow.
  const animation = picture.animate(
    [
      {
        transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      },
      { transform: "none" },
    ],
    { duration: DURATION_MS, easing: "cubic-bezier(0.25, 1, 0.5, 1)" },
  );

  animation.addEventListener("finish", finish);

  return finish;
};
