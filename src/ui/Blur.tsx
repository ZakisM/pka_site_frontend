import { useEffect, useRef, useState } from "react";
import { PLACEHOLDER_MAX_WIDTH } from "@/lib/youtube";

interface Look {
  // How many colours across it comes down to: 5 or 10, or another half of 160.
  dots: 5 | 10;
  // How much of it is lost to the dark, from 0 to 1.
  darken: number;
}

// The picture halved until it is a few dots of colour, then doubled back, comes
// out blurred. Halves and doubles, as Firefox takes its pixels from far apart
// in one bigger step, which leaves blocks. Drawn once and stretched, it costs
// nothing afterwards; a CSS blur this wide is worked out again whenever
// anything over it moves.
const WIDEST = 160;

const stepsTo = (dots: number) => {
  const down = [];

  for (let width = WIDEST; width > dots; width /= 2) {
    down.push(width);
  }

  return [...down, dots, ...down.toReversed()];
};

const paint = (canvas: HTMLCanvasElement, image: HTMLImageElement, { dots, darken }: Look) => {
  // Solid, so that nothing behind it is drawn: as large as the screen, it would
  // be blended with the page on every frame of anything that moves.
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
  // Richer, then darker: text sits on this. Overlaid on itself rather than
  // blended with "saturation", which gives a near-grey pixel whichever hue it
  // leans towards, at full strength: hard-edged blocks of colour.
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
      // A picture YouTube doesn't have comes back as a small grey one: stay dark.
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

/** A picture as soft light. Another one fades in over it once it has loaded. */
export const Blur = ({ src, dots, darken, className }: BlurProps) => {
  const [layers, setLayers] = useState([src]);

  if (layers.at(-1) !== src) {
    setLayers([...layers.filter((layer) => layer !== src).slice(-1), src]);
  }

  // The last one is behind it, unseen, and would still be drawn.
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
