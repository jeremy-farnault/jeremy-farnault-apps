"use client";

import "@jf/ui/globals.css";
import "./globals.css";
import { AppError } from "@jf/app-shell/error-page";

// When the root layout itself fails: the error page in a document of its own.
export default function GlobalError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-(--ground) font-sans antialiased">
        <AppError {...props} />
      </body>
    </html>
  );
}
