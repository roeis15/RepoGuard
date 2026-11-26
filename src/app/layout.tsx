import type { Metadata } from "next";
import { Urbanist, Gilda_Display } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";

const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-urbanist",
});

const gildaDisplay = Gilda_Display({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-gilda",
});

export const metadata: Metadata = {
  title: "RepoGuard — Security Operations & Quarantine Studio",
  description: "Local-first repository scanning, n8n inspection, and quarantine triage.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="he" dir="rtl" className={`${urbanist.variable} ${gildaDisplay.variable}`}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
