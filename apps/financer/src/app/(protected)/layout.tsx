import { CurrencySelector } from "@/components/currency-selector";
import { getHomeCurrency } from "@/lib/queries";
import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";
import { requireUserId } from "@jf/auth";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId("financer");
  const homeCurrency = await getHomeCurrency(userId);
  return (
    <ProtectedAppLayout
      appId="financer"
      startSlot={<CurrencySelector homeCurrency={homeCurrency} />}
    >
      {children}
    </ProtectedAppLayout>
  );
}
