import { UnifierClient } from "@/components/unifier-client";
import { getArcsAndPeople } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

export default async function UnifierPage() {
  const userId = await requireUserId("unifier");

  const { arcs, persons, slots, lastTouchAt } = await getArcsAndPeople(userId);

  return <UnifierClient arcs={arcs} persons={persons} slots={slots} lastTouchAt={lastTouchAt} />;
}
