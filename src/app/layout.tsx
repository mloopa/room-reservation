import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rezerwacja sal",
  description: "Rezerwacja sal Wydziału Technologii Kosmicznych AGH",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className="h-full">
      <body className="min-h-full bg-white text-base text-[var(--ink)] antialiased">{children}</body>
    </html>
  );
}
