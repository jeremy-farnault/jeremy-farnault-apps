import { withJfNext } from "@jf/app-shell/next-config";

export default withJfNext(
  {},
  // `/` is the offline shell the worker answers Noter's pages with (src/sw.ts).
  { serviceWorker: "src/sw.ts", precachePages: ["/"] }
);
