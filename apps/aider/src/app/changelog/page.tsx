import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("aider");

export default function ChangelogPage() {
  return <AppChangelogPage appId="aider" layout={ProtectedLayout} />;
}
