import { getDefaultCloseMonth } from "@/lib/month-close-data";
import { requireUserId } from "@jf/auth";
import { getTimeZone } from "@jf/auth/settings";
import { currentMonth } from "@jf/ui/dates";
import { redirect } from "next/navigation";

/** `/month`: the Month Wizard on the oldest month left incomplete, else last month. */
export default async function MonthCloseIndex() {
  const userId = await requireUserId("financer");
  const month = await getDefaultCloseMonth(userId, currentMonth(await getTimeZone()));
  redirect(`/month/${month}`);
}
