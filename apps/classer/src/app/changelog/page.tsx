import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("classer");

export default function ChangelogPage() {
  return <AppChangelogPage appId="classer" layout={ProtectedLayout} />;
}
