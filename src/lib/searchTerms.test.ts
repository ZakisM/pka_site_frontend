import { describe, expect, test } from "vite-plus/test";
import { searchTerms, termsPattern } from "./searchTerms";

// The parts of `text` that would be highlighted: splitting on a capture group
// alternates plain text and matches.
const marked = (text: string, query: string) =>
  text.split(termsPattern(searchTerms(query))).filter((_, index) => index % 2 === 1);

describe("termsPattern", () => {
  test("marks a word written with either apostrophe", () => {
    expect(marked("Kyle's new bike", "kyle’s")).toEqual(["Kyle's"]);
    expect(marked("Kyle’s new bike", "kyle's")).toEqual(["Kyle’s"]);
  });

  test("marks the longer of two overlapping words", () => {
    expect(marked("Taylor's bible story", "tay taylor")).toEqual(["Taylor"]);
  });

  test("treats the query as text, not a pattern", () => {
    expect(marked("What (really) happened?", "(really) happened?")).toEqual(["(really)", "happened?"]);
  });
});
