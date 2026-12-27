import { describe, expect, it } from "vitest";
import { pageFile, pageRevision, pinPageRevisions } from "./pin-page-revisions.mjs";

const page = (buildId) => `<html><script>{"b":"${buildId}"}</script><p>Notes</p></html>`;

describe("pinPageRevisions", () => {
  it("gives the same revision to two builds of the same page", () => {
    expect(pageRevision(page("AAA"), "AAA")).toBe(pageRevision(page("BBB"), "BBB"));
  });

  it("gives a new revision when the page changes", () => {
    expect(pageRevision(page("AAA"), "AAA")).not.toBe(
      pageRevision(page("AAA").replace("Notes", "Notebook"), "AAA")
    );
  });

  it("replaces each placeholder, whatever the quotes", () => {
    const source = `[{'revision':'jf-page:/','url':'/'},{"revision":"jf-page:/a","url":"/a"}]`;
    const pinned = pinPageRevisions(source, "AAA", () => page("AAA"));
    const revision = pageRevision(page("AAA"), "AAA");
    expect(pinned).toBe(
      `[{'revision':'${revision}','url':'/'},{"revision":"${revision}","url":"/a"}]`
    );
  });

  it("fails when a page is missing", () => {
    expect(() => pinPageRevisions(`{'revision':'jf-page:/'}`, "AAA", () => null)).toThrow(/\//);
  });

  it("finds Next's file for a route", () => {
    expect(pageFile("/")).toBe("index.html");
    expect(pageFile("/notes/archive")).toBe("notes/archive.html");
  });
});
