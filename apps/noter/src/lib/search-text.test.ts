import { wrapPlainTextAsDoc } from "@jf/ui/rich-text";
import { describe, expect, it } from "vitest";
import { noteSearchText, toPrefixTsQuery, tokenizeQuery } from "./search-text";

describe("noteSearchText", () => {
  it("indexes the editor's text, not its JSON", () => {
    const body = wrapPlainTextAsDoc("Crème brûlée\nsecond line");
    expect(noteSearchText("Café", body)).toBe("cafe creme brulee\nsecond line");
  });

  it("keeps the whole body, not a preview", () => {
    const long = "word ".repeat(100);
    expect(noteSearchText(null, wrapPlainTextAsDoc(long))).toHaveLength(long.trim().length);
  });

  it("takes a plain-text body as it is", () => {
    expect(noteSearchText(null, "Naïve")).toBe("naive");
    expect(noteSearchText(null, null)).toBe("");
  });
});

describe("toPrefixTsQuery", () => {
  it("keeps accented and non-Latin words", () => {
    expect(toPrefixTsQuery(" Crè  東京 ")).toBe("cre:* & 東京:*");
  });

  it("drops punctuation that would break the query", () => {
    expect(toPrefixTsQuery("a&b | c:* !")).toBe("a:* & b:* & c:*");
    expect(toPrefixTsQuery("!!")).toBe("");
  });
});

describe("tokenizeQuery", () => {
  it("splits the query into folded words, punctuation dropped", () => {
    expect(tokenizeQuery("  Crème-brûlée, café! ")).toEqual(["creme", "brulee", "cafe"]);
    expect(tokenizeQuery("...")).toEqual([]);
  });
});
