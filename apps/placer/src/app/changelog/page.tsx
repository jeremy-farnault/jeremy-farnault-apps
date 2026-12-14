import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("placer");

export default function ChangelogPage() {
  return <AppChangelogPage appId="placer" layout={ProtectedLayout} background={null} />;
}
