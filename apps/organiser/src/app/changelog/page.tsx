import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("organiser");

export default function ChangelogPage() {
  return <AppChangelogPage appId="organiser" layout={ProtectedLayout} />;
}
