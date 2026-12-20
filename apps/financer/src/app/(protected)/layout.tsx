import { CloseMonthButton } from "@/components/close-month-button";
import { CurrencySelector } from "@/components/currency-selector";
import { getHomeCurrency } from "@/lib/queries";
import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";
import { requireUserId } from "@jf/auth";
import { Suspense } from "react";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId("financer");
  const homeCurrency = await getHomeCurrency(userId);
  return (
    <ProtectedAppLayout
      appId="financer"
      startSlot={
        <div className="flex items-center gap-2">
          <CurrencySelector homeCurrency={homeCurrency} />
          <Suspense fallback={null}>
            <CloseMonthButton />
          </Suspense>
        </div>
      }
    >
      {children}
    </ProtectedAppLayout>
  );
}
