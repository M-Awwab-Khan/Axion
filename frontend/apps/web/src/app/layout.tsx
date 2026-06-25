import type { Metadata } from "next";
import { Baloo_2, Geist, Geist_Mono, Nunito } from "next/font/google";

import "../index.css";
// tldraw's CSS MUST load after Tailwind's preflight (via index.css above),
// otherwise Tailwind resets override tldraw's canvas/layer styles.
import "tldraw/tldraw.css";
import "katex/dist/katex.min.css";
import Providers from "@/components/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const baloo = Baloo_2({
  variable: "--font-baloo",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Learning Canvas | Axion",
  description:
    "A colorful AI study canvas for notes, questions, visual explanations, and short learning animations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} ${baloo.variable} ${nunito.variable} antialiased`}>
        <Providers>
          <div className="min-h-svh">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
