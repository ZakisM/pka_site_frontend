import { PLACEHOLDER_MAX_WIDTH, stillUrl, thumbnailUrl } from "@/lib/youtube";
import { useEffect, useRef, useState } from "react";

// The picture shrunk to a few blocks of colour, then grown back in smooth
// steps, comes out blurred. Drawn once and stretched over the page, it costs
// nothing afterwards; a CSS blur this wide is worked out again whenever
// anything over it moves.
const STEPS = [12, 24, 48, 96, 192];

const paint = (canvas: HTMLCanvasElement, image: HTMLImageElement) => {
  const context = canvas.getContext("2d");

  if (!context) {
    return;
  }

  context.imageSmoothingQuality = "high";

  let source: HTMLImageElement | HTMLCanvasElement = image;

  for (const width of STEPS) {
    const step = document.createElement("canvas");

    step.width = width;
    step.height = (width * 9) / 16;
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
  // Richer, then darker: text sits on this.
  context.globalCompositeOperation = "saturation";
  context.globalAlpha = 0.45;
  context.fillStyle = "hsl(0 100% 50%)";
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 0.66;
  context.fillStyle = "#0b0c0e";
  context.fillRect(0, 0, width, height);
};

const Layer = ({ src }: { src: string }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const image = new Image();

    image.addEventListener("load", () => {
      // A picture YouTube doesn't have comes back as a small grey one: stay dark.
      if (canvasRef.current && image.naturalWidth > PLACEHOLDER_MAX_WIDTH) {
        paint(canvasRef.current, image);
        setLoaded(true);
      }
    });
    image.src = src;
  }, [src]);

  return <canvas ref={canvasRef} width={192} height={108} data-loaded={loaded ? true : undefined} />;
};

/**
 * The light in the room: a still of the video, blurred behind the whole page.
 * It follows the video a quarter at a time, each still fading in over the last.
 */
export const Ambient = ({ videoId, fraction }: { videoId: string; fraction: number | undefined }) => {
  const src = fraction === undefined ? thumbnailUrl(videoId, "jpg") : stillUrl(videoId, fraction);
  const [layers, setLayers] = useState([src]);

  if (layers.at(-1) !== src) {
    setLayers([...layers.filter((layer) => layer !== src).slice(-1), src]);
  }

  return (
    <div aria-hidden className="ambient">
      {layers.map((layer) => (
        <Layer key={layer} src={layer} />
      ))}
    </div>
  );
};
