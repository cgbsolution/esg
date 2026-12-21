import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// Every page is rendered per request: its scripts carry the number the page policy asks for (src/middleware.ts).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ESG Portal", template: "%s | ESG Portal" },
  description: "Sustainability data, calculations and disclosures.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#164c40" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
