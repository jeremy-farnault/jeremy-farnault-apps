import { withJfNext } from "@jf/app-shell/next-config";

export default withJfNext(
  // Photos are resized in the browser before upload, so they stay well under this.
  { experimental: { serverActions: { bodySizeLimit: "4mb" } } }
);
