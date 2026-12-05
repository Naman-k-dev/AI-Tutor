import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MIDWAY — Discover, Don't Memorize",
  description:
    "Interactive Binary Search Socratic learning laboratory. Every answer begins with a better question.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#080D17] text-[#F1F5F9] selection:bg-[#5EEAD4]/20 selection:text-[#5EEAD4]">
        {children}
      </body>
    </html>
  );
}
