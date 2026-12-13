import { ArchivedHabitsGrid } from "@/components/archived-habits-grid";
import { type SortOption, getArchivedHabits, getUserHabitLogs } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

type Props = { searchParams: Promise<{ sort?: string }> };

export default async function Page({ searchParams }: Props) {
  const { sort: sortParam } = await searchParams;
  const userId = await requireUserId("routiner");
  const sort = (sortParam as SortOption | undefined) ?? "createdAt";

  const [habits, logs] = await Promise.all([
    getArchivedHabits(userId, sort),
    getUserHabitLogs(userId),
  ]);

  return <ArchivedHabitsGrid habits={habits} logs={logs} sort={sort} />;
}
