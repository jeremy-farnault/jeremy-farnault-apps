import { PlacerClient } from "@/components/placer-client";
import { getCategories, getSpots } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

export default async function PlacerPage() {
  const userId = await requireUserId("placer");

  const [categories, spots] = await Promise.all([getCategories(userId), getSpots(userId)]);

  return <PlacerClient spots={spots} categories={categories} />;
}
