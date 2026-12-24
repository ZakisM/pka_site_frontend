import { describe, expect, test } from "vite-plus/test";
import { displayTitle, numberBeside } from "./titles";

test("a title is shown whole", () => {
  expect(displayTitle(" PKA 825 W/ Harley:  Redemption Of Wings ")).toBe("PKA 825 W/ Harley: Redemption Of Wings");
});

describe("numberBeside", () => {
  test.each([
    ["PKA 825 W/ Harley: Redemption Of Wings", 825, undefined],
    ["Painkiller Already 45", 45, undefined],
    ["Woody Snaps? : PKA 719 W/ Harley", 719, undefined],
    ["PKA #310.", 310, undefined],
    ["PKA 100.5 The Lost Episode", 100.5, undefined],
    ["Woody Snaps?", 719, "PKA 719"],
    ["The one with 1719 bears", 719, "PKA 719"],
  ])("%s", (title, episodeNumber, shown) => {
    expect(numberBeside(title, episodeNumber)).toBe(shown);
  });
});
