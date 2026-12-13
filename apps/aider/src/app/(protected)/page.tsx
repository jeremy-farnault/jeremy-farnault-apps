import { ChatShell } from "@/components/chat-shell";
import { getSession } from "@jf/auth";

export default async function AiderPage() {
  const session = await getSession();

  return (
    <main className="w-full flex flex-col flex-1 px-4 pb-4">
      <ChatShell userName={session?.user.name} />
    </main>
  );
}
