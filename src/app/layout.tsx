import type { Metadata } from "next";
import { Suspense } from "react";
import Script from "next/script";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Preloader } from "@/components/ui/Preloader";

const geistSans = GeistSans;
const geistMono = GeistMono;

const f1Font = localFont({
  src: [
    {
      path: '../../public/fonts/f1Fonts/Formula1-Black.ttf',
      weight: '900',
      style: 'normal',
    },
    {
      path: '../../public/fonts/f1Fonts/Formula1-Bold_web.ttf',
      weight: '700',
      style: 'normal',
    },
    {
      path: '../../public/fonts/f1Fonts/Formula1-Regular-1.ttf',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/f1Fonts/Formula1-Wide.ttf',
      weight: '800',
      style: 'normal',
    }
  ],
  variable: '--font-f1',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    template: "%s | Slipstreams",
    default: "Slipstreams — F1 Schedules and Standings",
  },
  description: "Watch Formula 1 race schedules and standings on Slipstreams.",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Step 1: Adcash library */}
        <Script
          id="aclib"
          src="//acscdn.com/script/aclib.js"
          strategy="beforeInteractive"
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${f1Font.variable} antialiased`}
      >
        <Suspense fallback={null}>
          <Preloader />
        </Suspense>
        {children}

        {/* Step 2: Autotag script (runs after the library loads) */}
        <Script id="adcash-autotag" strategy="afterInteractive">
          {`
             aclib.runPop({
               zoneId: '12382042',
            });
          `}
        </Script>
      </body>
    </html>
  );
}
