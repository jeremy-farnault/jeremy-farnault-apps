import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("unifier");

export default function ChangelogPage() {
  return <AppChangelogPage appId="unifier" layout={ProtectedLayout} />;
}
