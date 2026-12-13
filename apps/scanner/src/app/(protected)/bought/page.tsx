import { BoughtList } from "@/components/bought-list";
import { getBought } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

export default async function BoughtPage() {
  const items = await getBought(await requireUserId("scanner"));
  return <BoughtList items={items} />;
}
