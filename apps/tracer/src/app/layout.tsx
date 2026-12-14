import "@jf/ui/globals.css";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";

export const metadata = appMetadata({
  name: "Tracer",
  description: "Tokyo territory game",
  installable: false,
});

export const viewport = appViewport("#b63a3a", { cover: false });

export default function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AppRoot
      serviceWorker={false}
      toaster={{
        position: "top-right",
        toastOptions: { classNames: { toast: "!left-auto !right-8 !w-fit" } },
      }}
    >
      {children}
      {modal}
    </AppRoot>
  );
}
