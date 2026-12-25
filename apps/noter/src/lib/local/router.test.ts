import { describe, expect, it } from "vitest";
import { parseView } from "./router";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("parseView", () => {
  it("reads the four kinds of page", () => {
    expect(parseView("/")).toEqual({ kind: "folder", folderId: null });
    expect(parseView(`/${ID}`)).toEqual({ kind: "folder", folderId: ID });
    expect(parseView(`/note/${ID}`)).toEqual({ kind: "note", noteId: ID });
    expect(parseView("/archive")).toEqual({ kind: "archive" });
  });

  it("names nothing for paths that aren't ids", () => {
    expect(parseView("/hello")).toBeNull();
    expect(parseView("/note/hello")).toBeNull();
    expect(parseView(`/${ID}/more`)).toBeNull();
  });
});
