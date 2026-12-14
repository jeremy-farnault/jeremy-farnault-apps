import "@jf/ui/globals.css";
import "./globals.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Doser",
  description: "Pill and symptom tracker",
});

export const viewport = appViewport("#eb7f00");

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
