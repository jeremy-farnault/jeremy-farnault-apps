import type { ChangelogEntry } from "../types";

export const exposerEntries: ChangelogEntry[] = [
  {
    id: "exposer-feed-loading-more",
    date: "2026-12-20",
    kind: "improved",
    title: "See when more posts are on their way",
    description:
      "Scrolling to the bottom of a portfolio shows a spinner while the next posts load, so the end of what's loaded no longer looks like the end of the portfolio.",
    apps: ["exposer"],
  },
  {
    id: "exposer-lighter-portfolio",
    date: "2026-12-15",
    kind: "improved",
    title: "Portfolios open faster",
    description:
      "A public portfolio page now downloads less than two thirds of what it did: the editor used to add and edit pieces loads only for the portfolio's owner.",
    apps: ["exposer"],
  },
  {
    id: "exposer-mobile-post",
    date: "2026-10-10",
    kind: "fixed",
    title: "Posts fit your phone",
    description: "On mobile, a post opens full screen and the draft switch no longer overflows.",
    apps: ["exposer"],
  },
  {
    id: "exposer-launch",
    date: "2026-08-30",
    kind: "new",
    title: "Exposer is live",
    description:
      "A photo portfolio you can share. Publish collections of your work on your own public page, at your own handle.",
    apps: ["exposer"],
  },
];
