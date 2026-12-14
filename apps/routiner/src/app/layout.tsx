import "@jf/ui/globals.css";
import "./globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Routiner",
  description: "Habit tracker",
});

export const viewport = appViewport("#ffaf51");

export default function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AppRoot
      toaster={{
        position: "bottom-right",
        toastOptions: { classNames: { toast: "!left-auto !right-8 !w-fit" } },
      }}
    >
      {children}
      {modal}
    </AppRoot>
  );
}
