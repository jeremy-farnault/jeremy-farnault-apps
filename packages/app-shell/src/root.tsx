import { ThemeScript, ThemedToaster } from "@jf/ui";
import { Bricolage_Grotesque, Geist_Mono } from "next/font/google";
import type { ComponentProps, ReactNode } from "react";
import { ServiceWorkerRegister } from "./service-worker-register";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  axes: ["opsz"],
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const DEFAULT_TOASTER: ComponentProps<typeof ThemedToaster> = {
  toastOptions: { classNames: { toast: "!w-fit" } },
};

interface AppRootProps {
  children: ReactNode;
  /** Sonner's options, when the app places its toasts differently. */
  toaster?: ComponentProps<typeof ThemedToaster>;
  /** Registers public/sw.js. Off for apps that aren't installable. */
  serviceWorker?: boolean;
}

/**
 * Every app's root layout: the document, the fonts, the theme script (before paint, so no
 * flash), the toaster and the service worker. The app's layout imports its CSS before this.
 */
export function AppRoot({
  children,
  toaster = DEFAULT_TOASTER,
  serviceWorker = true,
}: AppRootProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body
        className={`${bricolage.variable} ${geistMono.variable} font-sans antialiased bg-(--surface-200) flex flex-col items-center justify-start`}
      >
        {children}
        <ThemedToaster {...toaster} />
        {serviceWorker && <ServiceWorkerRegister />}
      </body>
    </html>
  );
}
