// Placeholder until the first swipe loop (ticket 02). Open to everyone: Voter has no login gate.
export default function HomePage() {
  return (
    <main className="flex w-full flex-1 flex-col items-center justify-center gap-2 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Voter</h1>
      <p className="text-(--text-subtle)">Swipe to rank famous people, with everyone else.</p>
    </main>
  );
}
