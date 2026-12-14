import "@jf/ui/globals.css";
import "@/app/globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Unifier",
  description:
    "Keep your relationships in hand — a record for the people you tend, a nudge for the people you drift from.",
});

export const viewport = appViewport("#3f8da6");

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
