import type { ChangelogEntry } from "../types";

export const aiderEntries: ChangelogEntry[] = [
  {
    id: "aider-allocation",
    date: "2026-12-16",
    kind: "new",
    title: "Ask how your wealth is spread",
    description:
      "Ask Aider how much of your money is in equity, whether you lean too much on home markets, or what you're short of against your target mix. It reads the same allocation as Financer's Portfolio tab.",
    apps: ["aider"],
  },
  {
    id: "aider-local-today",
    date: "2026-12-15",
    kind: "fixed",
    title: '"Today" means your day, even after midnight',
    description:
      'Aider now knows the date in Stockholm time, so just after midnight "today" no longer points at the day before.',
    apps: ["aider"],
  },
  {
    id: "aider-faster-answers",
    date: "2026-12-15",
    kind: "improved",
    title: "Answers start sooner",
    description:
      "When a question needs none of your app data, Aider now answers in one pass instead of two, and the reply starts appearing as soon as the model writes it.",
    apps: ["aider"],
  },
  {
    id: "aider-cleaner-chat-history",
    date: "2026-12-14",
    kind: "fixed",
    title: "Interrupted replies are kept, and errors stay out of the chat",
    description:
      'A reply cut off midway is saved as far as it got, and the "Aider isn\'t reachable" note is no longer read back to the model as something Aider said. A broken chat link opens a new chat instead of an error page.',
    apps: ["aider"],
  },
  {
    id: "aider-cross-app-tools",
    date: "2026-08-29",
    kind: "new",
    title: "Ask about your other apps",
    description:
      "Aider can look things up in the other apps: your journal, your rankings, your workouts, your assets. Its answers come formatted, and it says which apps it checked.",
    apps: ["aider"],
  },
  {
    id: "aider-history",
    date: "2026-08-25",
    kind: "new",
    title: "Conversation history",
    description: "Your chats are saved in a sidebar, so you can pick one up where you left it.",
    apps: ["aider"],
  },
  {
    id: "aider-launch",
    date: "2026-08-23",
    kind: "new",
    title: "Aider is live",
    description:
      "An AI assistant running at home on a Raspberry Pi: slow, but nothing leaves the house. Pick a model and chat.",
    apps: ["aider"],
  },
];
