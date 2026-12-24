import { useEffect, useRef, useState } from "react";
import { PLACEHOLDER_MAX_WIDTH } from "@/lib/youtube";

interface Look {
  // How many pixels wide the picture is reduced to. Must be 160 halved some
  // number of times.
  dots: 5 | 10;
  // How much to darken it, from 0 to 1.
  darken: number;
}

// Blurs by halving the picture down to a few pixels and doubling it back up. In
// steps of two because Firefox samples too few pixels in one big step, which
// leaves blocks. Drawn once and stretched, it then costs nothing; a CSS blur
// this wide is recalculated whenever anything over it moves.
const WIDEST = 160;

const stepsTo = (dots: number) => {
  const down = [];

  for (let width = WIDEST; width > dots; width /= 2) {
    down.push(width);
  }

  return [...down, dots, ...down.toReversed()];
};

const paint = (canvas: HTMLCanvasElement, image: HTMLImageElement, { dots, darken }: Look) => {
  // Opaque, so the browser can skip what is behind it. It covers the screen,
  // and would otherwise be blended with the page on every frame of an
  // animation.
  const context = canvas.getContext("2d", { alpha: false });

  if (!context) {
    return;
  }

  context.imageSmoothingQuality = "high";

  let source: HTMLImageElement | HTMLCanvasElement = image;

  for (const width of stepsTo(dots)) {
    const step = document.createElement("canvas");

    step.width = width;
    step.height = Math.max(2, Math.round((width * 9) / 16));
    const drawing = step.getContext("2d");

    if (!drawing) {
      return;
    }

    drawing.imageSmoothingQuality = "high";
    drawing.drawImage(source, 0, 0, step.width, step.height);
    source = step;
  }

  const { width, height } = canvas;

  context.drawImage(source, 0, 0, width, height);
  // More saturated, then darker, because text sits on this. Uses "overlay"
  // because "saturation" turns near-grey pixels into hard-edged blocks of
  // strong colour.
  context.globalCompositeOperation = "overlay";
  context.globalAlpha = 0.6;
  context.drawImage(source, 0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = darken;
  context.fillStyle = "#0b0c0e";
  context.fillRect(0, 0, width, height);
};

const Layer = ({ src, dots, darken, onShown }: Look & { src: string; onShown: () => void }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const image = new Image();

    image.addEventListener("load", () => {
      // For a missing picture YouTube sends a small grey one: stay dark.
      if (canvasRef.current && image.naturalWidth > PLACEHOLDER_MAX_WIDTH) {
        paint(canvasRef.current, image, { dots, darken });
        setLoaded(true);
      }
    });
    image.src = src;
  }, [src, dots, darken]);

  return (
    <canvas
      ref={canvasRef}
      width={192}
      height={108}
      data-loaded={loaded ? true : undefined}
      onTransitionEnd={onShown}
    />
  );
};

interface BlurProps extends Look {
  src: string;
  className: string;
}

/** A picture as soft light. A new one fades in over the last once it has loaded. */
export const Blur = ({ src, dots, darken, className }: BlurProps) => {
  const [layers, setLayers] = useState([src]);

  if (layers.at(-1) !== src) {
    setLayers([...layers.filter((layer) => layer !== src).slice(-1), src]);
  }

  // The old layer is now covered, but the browser would still draw it.
  const dropLast = () => setLayers((shown) => (shown.at(-1) === src ? [src] : shown));

  return (
    <div aria-hidden className={`blur-layers ${className}`}>
      {layers.map((layer) => (
        <Layer
          key={layer}
          src={layer}
          dots={dots}
          darken={darken}
          onShown={() => {
            if (layer === src) {
              dropLast();
            }
          }}
        />
      ))}
    </div>
  );
};
