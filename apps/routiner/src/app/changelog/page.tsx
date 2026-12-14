import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("routiner");

export default function ChangelogPage() {
  return <AppChangelogPage appId="routiner" layout={ProtectedLayout} />;
}
