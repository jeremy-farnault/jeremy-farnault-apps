import "@jf/ui/globals.css";
import "@/app/globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Scanner",
  description: "Track the things you want to buy and see where each one is cheapest right now.",
});

export const viewport = appViewport("#b0367f");

export default function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AppRoot>
      {children}
      {modal}
    </AppRoot>
  );
}
