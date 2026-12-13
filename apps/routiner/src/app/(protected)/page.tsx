import { HabitsGrid } from "@/components/habits-grid";
import { type SortOption, getHabits, getUserHabitLogs } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

type Props = { searchParams: Promise<{ sort?: string }> };

export default async function Page({ searchParams }: Props) {
  const { sort: sortParam } = await searchParams;
  const userId = await requireUserId("routiner");
  const sort = (sortParam as SortOption | undefined) ?? "createdAt";

  const [habits, logs] = await Promise.all([getHabits(userId, sort), getUserHabitLogs(userId)]);

  return <HabitsGrid key={sort} habits={habits} logs={logs} sort={sort} />;
}
