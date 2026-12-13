import { ExposerLock } from "@/components/exposer-lock";
import { HandleSettings } from "@/components/handle-settings";
import { TagSettings } from "@/components/tag-settings";
import { getUserTags } from "@/lib/tag-actions";
import { getSessionUser } from "@/lib/user";
import { unwrap } from "@jf/auth/action";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect("/");
  if (sessionUser.access.status === "locked") return <ExposerLock access={sessionUser.access} />;

  const tags = await unwrap(getUserTags());

  return (
    <main className="flex w-full flex-1 flex-col gap-8 px-4 py-8">
      <h1 className="text-xl font-semibold text-(--text)">Settings</h1>
      <HandleSettings currentHandle={sessionUser.handle ?? ""} />
      <TagSettings initialTags={tags} />
    </main>
  );
}
