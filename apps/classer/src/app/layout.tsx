import "@jf/ui/globals.css";
import "@/app/globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Classer",
  description: "Personal ranked lists",
});

export const viewport = appViewport("#84cdb4");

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
