import type { Metadata, Viewport } from "next";
import ServiceWorkerRegister from "@/components/game-shell/ServiceWorkerRegister";
import "./globals.css";
import "./game-shell.css";
import "./ui-restructure.css";
// ROMBAK TOTAL (Agen A): sistem motion + overlay bersama — diimpor di
// sini setelah CSS shell supaya kelas .cl-anim-*, .cl-slide-*,
// .cl-overlay-*, .cl-press tersedia di semua layar.
import "./motion.css";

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
  minimumScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#05080f",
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
        {children}
      </body>
    </html>
  );
}
