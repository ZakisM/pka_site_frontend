import { StageScreen } from "@/stage/StageScreen";
import { createFileRoute } from "@tanstack/react-router";

// Home and every episode share one stage, which stays mounted as the pages
// under it change: taking the player's iframe out of the document ends it.
export const Route = createFileRoute("/_stage")({
  component: StageScreen,
});
