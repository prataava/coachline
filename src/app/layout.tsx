import type { Metadata } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "COACHLINE — Real Football Manager",
  description:
    "Simulasi kehidupan pelatih sepak bola profesional: bangun karier, atur taktik, latih skuad, dan menangkan pertandingan.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-night-900 text-zinc-100 antialiased">
        <Nav />
        {children}
      </body>
    </html>
  );
}
