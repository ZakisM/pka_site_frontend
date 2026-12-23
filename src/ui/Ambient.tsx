import { stillUrl, thumbnailUrl } from "@/lib/youtube";
import { Blur } from "./Blur";

/**
 * The light in the room: a still of the video, blurred behind the whole page.
 * It follows the video a quarter at a time, each still fading in over the last.
 */
export const Ambient = ({ videoId, fraction }: { videoId: string; fraction: number | undefined }) => (
  <Blur
    src={fraction === undefined ? thumbnailUrl(videoId, "jpg") : stillUrl(videoId, fraction)}
    dots={10}
    darken={0.66}
    className="ambient"
  />
);
