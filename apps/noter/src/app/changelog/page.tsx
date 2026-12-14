import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("noter");

export default function ChangelogPage() {
  return <AppChangelogPage appId="noter" layout={ProtectedLayout} />;
}
