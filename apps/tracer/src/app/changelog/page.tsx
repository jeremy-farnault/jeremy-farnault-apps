import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("tracer");

export default function ChangelogPage() {
  return (
    <AppChangelogPage
      appId="tracer"
      layout={ProtectedLayout}
      background={null}
      contentClassName="h-full pt-16"
    />
  );
}
