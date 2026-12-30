import type { ChangelogEntry } from "../types";

export const noterEntries: ChangelogEntry[] = [
  {
    id: "noter-open-note-sync",
    date: "2026-12-30",
    kind: "fixed",
    title: "Edits from another device always arrive",
    description:
      "A note left open on one device now picks up what you wrote on another, instead of keeping the older version even after a refresh.",
    apps: ["noter"],
  },
  {
    id: "noter-edit-offline",
    date: "2026-12-26",
    kind: "new",
    title: "Edit your notes offline",
    description:
      "Everything in Noter now works without a connection: write and edit notes, create and move folders, pin, colour, archive and set reminders. Changes show at once, are kept on your device, even if you close the tab, and are saved to your account as soon as you're back online. Anything the server refuses is never lost: it waits behind a warning in the header, to retry or discard.",
    apps: ["noter"],
  },
  {
    id: "noter-read-offline",
    date: "2026-12-25",
    kind: "new",
    title: "Read your notes offline",
    description:
      "Noter opens without a connection, a note's link included, and shows your notes from your device. Search works offline too, and shows results as you type. While offline it reads only, and says so: editing comes back with the connection, and a save that didn't make it is sent then.",
    apps: ["noter"],
  },
  {
    id: "noter-instant-folders",
    date: "2026-12-25",
    kind: "improved",
    title: "Folders open instantly",
    description:
      "Noter keeps a copy of your notes on your device and shows them from there: folders, the archive and your notes open at once, without waiting for the server, and the sort you pick is remembered on the device.",
    apps: ["noter"],
  },
  {
    id: "noter-faster-open",
    date: "2026-12-24",
    kind: "improved",
    title: "Noter opens faster",
    description:
      "Noter's pages load their notes and folders all at once, and the note editor loads in the background instead of before your grid shows, so the app is on screen sooner.",
    apps: ["noter"],
  },
  {
    id: "noter-lighter-saves",
    date: "2026-12-24",
    kind: "improved",
    title: "Lighter saving while you type",
    description:
      "Saving a note no longer reloads the page behind it after every pause in typing: the grid catches up once, when you close the note. A save still pending when you close it is kept.",
    apps: ["noter"],
  },
  {
    id: "noter-dark-colours",
    date: "2026-12-22",
    kind: "improved",
    title: "Note colours in dark mode",
    description:
      "In dark mode notes and folders are filled with a deep shade of their colour instead of all looking the same dark grey, so you can find them by colour as in light mode.",
    apps: ["noter"],
  },
  {
    id: "noter-search-accents-and-quiet-reminders",
    date: "2026-12-14",
    kind: "fixed",
    title: "Search finds accented words, and deleted reminders stay quiet",
    description:
      "Search now matches words with accents or in any script, and looks only at what you wrote. A reminder no longer notifies you once its block is deleted or its note archived.",
    apps: ["noter"],
  },
  {
    id: "noter-reminders-push-again",
    date: "2026-12-12",
    kind: "fixed",
    title: "Reminders notify you again",
    description:
      "Reminder notifications weren't being sent. They are now, and a repeating reminder that was missed moves on to its next time instead of firing again and again.",
    apps: ["noter"],
  },
  {
    id: "noter-instant-pin-archive",
    date: "2026-11-05",
    kind: "improved",
    title: "Pin and archive instantly",
    description:
      "Pinning or archiving a note moves it straight away, without waiting for the server.",
    apps: ["noter"],
  },
  {
    id: "noter-dividers-dark",
    date: "2026-11-03",
    kind: "fixed",
    title: "Dividers show in dark mode",
    description: "Lines between sections no longer disappear on a dark background.",
    apps: ["noter"],
  },
  {
    id: "noter-reminders",
    date: "2026-05-21",
    kind: "new",
    title: "Reminders",
    description:
      "Add a date to a note to get a push notification when it's due. The bell shows what's coming up, and due notes stand out.",
    apps: ["noter"],
  },
  {
    id: "noter-mobile-editor",
    date: "2026-05-19",
    kind: "improved",
    title: "Full-screen notes on mobile",
    description: "On a phone, a note opens full screen and stays clear of the keyboard.",
    apps: ["noter"],
  },
  {
    id: "noter-folder-colours",
    date: "2026-05-05",
    kind: "new",
    title: "Colourful folders",
    description:
      "Give each folder a colour. Folders sort by your latest edit, and cards sit two to a row on mobile.",
    apps: ["noter"],
  },
  {
    id: "noter-rich-text",
    date: "2026-05-04",
    kind: "new",
    title: "Format your notes",
    description: "Bold, italic, headings and lists, plus checklists you can tick off as you go.",
    apps: ["noter"],
  },
  {
    id: "noter-redesign",
    date: "2026-04-23",
    kind: "improved",
    title: "A cleaner look",
    description: "A redesigned main page and archive, with a new header.",
    apps: ["noter"],
  },
  {
    id: "noter-launch",
    date: "2026-04-14",
    kind: "new",
    title: "Noter is live",
    description:
      "Notes in folders. Pin the ones that matter, archive the rest, and install it on your phone.",
    apps: ["noter"],
  },
];
