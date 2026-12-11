import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono-raw", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = { title: "Ledgerly", description: "Invoicing for small businesses.", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${mono.variable} h-full antialiased`}>
      <body className="site flex min-h-full flex-col bg-ss-paper font-site text-[14px] text-ss-ink">{children}</body>
    </html>
  );
}
