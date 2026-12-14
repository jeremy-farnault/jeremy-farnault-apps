import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("journaler");

export default function ChangelogPage() {
  return <AppChangelogPage appId="journaler" layout={ProtectedLayout} />;
}
