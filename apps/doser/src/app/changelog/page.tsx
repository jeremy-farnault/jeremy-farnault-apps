import { AppChangelogPage, changelogMetadata } from "@jf/app-shell/changelog";
import ProtectedLayout from "../(protected)/layout";

export const metadata = changelogMetadata("doser");

export default function ChangelogPage() {
  return <AppChangelogPage appId="doser" layout={ProtectedLayout} />;
}
