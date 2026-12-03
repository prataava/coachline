import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import NavGate from "@/components/NavGate";
import ServiceWorkerRegister from "@/components/game-shell/ServiceWorkerRegister";
import "./globals.css";
import "./game-shell.css";
import "./ui-restructure.css";

export const metadata: Metadata = {
  title: "COACHLINE — Real Football Manager",
  description:
    "Simulasi kehidupan pelatih sepak bola profesional: bangun karier, atur taktik, latih skuad, dan menangkan pertandingan.",
  // PWA (Phase 3, agen SHELL): installable app, bukan website biasa.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "COACHLINE",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: false,
  themeColor: "#070b09",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased">
        <ServiceWorkerRegister />
        {/* F2: Nav website hanya di rute legacy — NavGate tidak me-mount
            <Nav/> sama sekali di rute game ("/" + "/game/*") atau saat
            rute legacy dibuka dari shell (?shell=1). Bukan CSS hack. */}
        <Suspense fallback={null}>
          <NavGate />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
