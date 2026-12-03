import type { NextConfig } from "next";

// Content-Security-Policy untuk Next.js 15 App Router + Three.js +
// framer-motion. Praktik standar: Next butuh inline script/style
// ('unsafe-inline'); 'unsafe-eval' HANYA di development (webpack HMR /
// Fast Refresh memakai eval) dan TIDAK PERNAH di production.
// Aplikasi ini tidak memuat resource eksternal (font/gambar/script semua
// self-hosted), jadi sumber lain dibatasi ke 'self' / data: / https:.
// frame-ancestors 'none' + object-src 'none' + base-uri 'self' menutup
// clickjacking / plugin / base-injection.
const isDev = process.env.NODE_ENV !== "production";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["framer-motion", "lucide-react"],
  },
  compiler: {
    removeConsole: { exclude: ["error", "warn"] },
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return [
      {
        // "/home" bukan rute yang ada (game entry adalah "/") — dulu
        // diketik langsung menghasilkan 404. Arahkan ke game entry.
        source: "/home",
        destination: "/",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspDirectives.join("; "),
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
