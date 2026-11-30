import type { Metadata, Viewport } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "COACHLINE — Real Football Manager",
  description:
    "Simulasi kehidupan pelatih sepak bola profesional: bangun karier, atur taktik, latih skuad, dan menangkan pertandingan.",
};

export const viewport: Viewport = {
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
        <Nav />
        {children}
      </body>
    </html>
  );
}
