import type { Metadata } from "next";
import { Geist, Geist_Mono, Syne, Space_Grotesk, Fraunces, Unbounded } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Public-site identity fonts — Syne for cinematic display type,
// Space Grotesk for readable body copy. Scoped to the public site via
// `.site-scope`; the app/portal keep Geist.
const syne = Syne({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

// Fraunces — variable serif for the editorial display headlines on the
// homepage ("Editorial Gallery Light" direction). Exposed as --font-serif and
// consumed via the .font-serif-display helper in globals.css.
const fraunces = Fraunces({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600", "700"],
});

// Unbounded — wide futuristic display face for the homepage's "Neo-Future /
// Ember Glow" reskin (STYLE-4). Exposed as --font-future and consumed via the
// .site-future heading rules / .font-future helper in globals.css. All other
// pages keep Syne / Fraunces — this variable is only referenced inside the
// .site-future scope.
const unbounded = Unbounded({
  variable: "--font-future",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://astaportal.online"),
  title: {
    default: "ASTA AGENCY — Websites and videos, delivered by one studio.",
    template: "%s · ASTA AGENCY",
  },
  description:
    "ASTA AGENCY designs and builds websites, web apps and e-commerce, and produces brand, food and property videos. Two creative divisions, one accountable team.",
  keywords: ["ASTA AGENCY", "web agency", "video production", "websites", "brand videos"],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "ASTA AGENCY — Websites and videos, delivered by one studio.",
    description: "Website & digital services and video production & creative services, delivered by one accountable team.",
    type: "website",
    url: "https://astaportal.online",
    siteName: "ASTA AGENCY",
    images: [{ url: "/icons/og.png", width: 1200, height: 630, alt: "ASTA AGENCY" }],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${syne.variable} ${spaceGrotesk.variable} ${fraunces.variable} ${unbounded.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
