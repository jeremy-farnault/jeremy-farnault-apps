import "@jf/ui/globals.css";
import "@/app/globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Financer",
  description: "Personal budgeting",
});

export const viewport = appViewport("#b186c6");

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
