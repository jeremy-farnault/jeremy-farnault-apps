import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("financer");

export default function ChangelogPage() {
  return <AppChangelogPage appId="financer" layout={ProtectedLayout} />;
}
