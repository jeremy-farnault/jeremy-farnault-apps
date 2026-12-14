import "@jf/ui/globals.css";
import { AppRoot } from "@jf/app-shell/root";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Outils",
  description: "Sign in to Outils",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <AppRoot serviceWorker={false}>{children}</AppRoot>;
}
