// COACHLINE — AppSidebar (GELOMBANG 2: SIDEBAR VERTIKAL).
// Navigasi utama vertikal ala aplikasi — menggantikan nav horizontal
// legacy (Nav.tsx / .cl2-navrail). Dipakai dua tempat:
//   - variant="game": shell "/" — 16 item dalam 4 seksi, lompat layar
//     lewat navigate() (push, semantik tombol kembali tetap terjaga).
//     Sidebar TIDAK berisi tombol Back sendiri.
//   - variant="legacy": GameLegacyWrapper — tautan rute klasik
//     (?shell=1) + "Back to Title" (dengan clearPersistedScreen).
//
// Ikon: SVG hand-rolled gaya MenuIcon (MainMenu.tsx) — 24×24, stroke
// currentColor, strokeWidth 1.8, fill none — TANPA lucide-react.
// Active state game: cocokkan state.current persis; parent grouping:
// dressing-room dan career-wizard aktif sebagai "Karier Manajer".
//
// Collapse (viewport ≥1024px): lebar penuh 240px ↔ rail 64px, state
// di localStorage key coachline:game:sidebar-collapsed. Di bawah
// 1024px ATAU landscape pendek, CSS memaksa mode rail (lihat
// game-shell.css) apa pun nilai collapsed — label disembunyikan CSS,
// nama tetap terbaca lewat title/aria-label tiap item.
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GameScreen } from "@/lib/game/screens";
import { clearPersistedScreen } from "@/lib/game/screens";

/* ------------------------- ikon ------------------------- */

export type SidebarIconKind =
  | "home"
  | "grid"
  | "career"
  | "locker"
  | "quick"
  | "jersey"
  | "shield"
  | "online"
  | "trophy"
  | "training"
  | "watch"
  | "star"
  | "load"
  | "legacy"
  | "settings"
  | "profile"
  | "play"
  | "users"
  | "tactics";

/** Pola yang sama dengan MenuIcon (MainMenu.tsx): 24×24, stroke
 *  currentColor 1.8, fill none. Path "load", "quick", "online",
 *  "settings", "profile", "watch", "legacy" disalin dari MenuIcon;
 *  sisanya digambar baru dengan gaya yang sama. */
function SidebarIcon({ kind }: { kind: SidebarIconKind }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (kind) {
    case "home":
      return (
        <svg {...common}>
          <path d="M4 11 L12 4 L20 11" />
          <path d="M6 9.5 V20 H18 V9.5" />
        </svg>
      );
    case "grid":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="7" height="7" rx="1.5" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" />
          <rect x="13" y="13" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "career":
      // Papan klip: karier manajer.
      return (
        <svg {...common}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4.5 V3 h6 v1.5" />
          <path d="M9 12 h6 M9 16 h4" />
        </svg>
      );
    case "locker":
      // Loker ruang ganti: dua pintu + gagang.
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="1.5" />
          <path d="M12 3 V21" />
          <path d="M8.5 12 h1 M14.5 12 h1" />
        </svg>
      );
    case "quick":
      // Disalin dari MenuIcon "quick" (petir).
      return (
        <svg {...common}>
          <path d="M13 2 L4.5 13.5 H11 L9.5 22 L19 10 H12.5 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "jersey":
      // Kaos pemain (Player Career / daftar pemain).
      return (
        <svg {...common}>
          <path d="M9 4 L5 6 L7 9.5 L9 8 V20 H15 V8 L17 9.5 L19 6 L15 4 C14 5.2 10 5.2 9 4 Z" />
        </svg>
      );
    case "shield":
      // Perisai klub (My Club).
      return (
        <svg {...common}>
          <path d="M12 3 L19 5.5 V11 C19 15.8 16 19.3 12 21 C8 19.3 5 15.8 5 11 V5.5 Z" />
          <path d="M9 11.5 L11.2 13.7 L15 9.5" />
        </svg>
      );
    case "online":
      // Disalin dari MenuIcon "online" (globe).
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12 h18 M12 3 c-5 5.5-5 12.5 0 18 M12 3 c5 5.5 5 12.5 0 18" />
        </svg>
      );
    case "trophy":
      // Piala (Challenge).
      return (
        <svg {...common}>
          <path d="M8 4 h8 v5 a4 4 0 0 1-8 0 Z" />
          <path d="M8 5 H5.5 a2.5 2.5 0 0 0 2.6 4 M16 5 h2.5 a2.5 2.5 0 0 1-2.6 4" />
          <path d="M12 13 v3 M8.5 19 h7 M10 16 h4" />
        </svg>
      );
    case "training":
      // Stopwatch (Latihan).
      return (
        <svg {...common}>
          <circle cx="12" cy="13.5" r="6.5" />
          <path d="M12 10 v3.5 l2.5 1.5" />
          <path d="M9.5 2.5 h5 M12 2.5 V7" />
        </svg>
      );
    case "watch":
      // Disalin dari MenuIcon "watch" (layar + play).
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <path d="M10 9.5 L15 12 L10 14.5 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "star":
      // Bintang (Legenda) — bentuk bintang yang sama dengan MenuIcon "new".
      return (
        <svg {...common}>
          <path d="M12 3.5 L13.8 8.2 L18.5 9 L14.8 12 L16 16.8 L12 14.2 L8 16.8 L9.2 12 L5.5 9 L10.2 8.2 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "load":
      // Disalin dari MenuIcon "load" (folder).
      return (
        <svg {...common}>
          <path d="M3 7 a2 2 0 0 1 2-2 h4 l2 2 h8 a2 2 0 0 1 2 2 v8 a2 2 0 0 1-2 2 H5 a2 2 0 0 1-2-2 Z" />
          <path d="M3 9 h18" />
        </svg>
      );
    case "legacy":
      // Disalin dari MenuIcon "legacy" (jam).
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7 v5 l3.5 2" />
        </svg>
      );
    case "settings":
      // Disalin dari MenuIcon "settings" (gear).
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2.5 v3 M12 18.5 v3 M2.5 12 h3 M18.5 12 h3 M5 5 l2.1 2.1 M16.9 16.9 L19 19 M19 5 l-2.1 2.1 M7.1 16.9 L5 19" />
        </svg>
      );
    case "profile":
      // Disalin dari MenuIcon "profile" (orang).
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20 C 4.5 15.5 8 13.5 12 13.5 C 16 13.5 19.5 15.5 19.5 20" />
        </svg>
      );
    case "play":
      // Segitiga play (Play Center).
      return (
        <svg {...common}>
          <path d="M8 5 L19 12 L8 19 Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "users":
      // Dua orang (Skuad).
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3.5 19 C3.5 15 6 13.5 9 13.5 C12 13.5 14.5 15 14.5 19" />
          <circle cx="16.5" cy="9" r="2.8" />
          <path d="M15.8 13.8 C18 13.8 20 15.2 20 18.5" />
        </svg>
      );
    case "tactics":
      // Papan taktik: lapangan + garis tengah + lingkaran tengah.
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
          <path d="M12 5 V19" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

/* ------------------------- item game ------------------------- */

export interface GameSidebarItem {
  screen: GameScreen;
  label: string;
  icon: SidebarIconKind;
  testId: string;
}

export interface GameSidebarSection {
  title: string;
  items: GameSidebarItem[];
}

export const GAME_SIDEBAR_SECTIONS: readonly GameSidebarSection[] = [
  {
    title: "Utama",
    items: [
      { screen: "menu", label: "Beranda", icon: "home", testId: "sidebar-nav-menu" },
      { screen: "modes", label: "Mode Permainan", icon: "grid", testId: "sidebar-nav-modes" },
    ],
  },
  {
    title: "Karier",
    items: [
      { screen: "career-hub", label: "Karier Manajer", icon: "career", testId: "sidebar-nav-career-hub" },
      { screen: "dressing-room", label: "Ruang Ganti", icon: "locker", testId: "sidebar-nav-dressing-room" },
    ],
  },
  {
    title: "Mode",
    items: [
      { screen: "quickplay", label: "Quick Play", icon: "quick", testId: "sidebar-nav-quickplay" },
      { screen: "player-career", label: "Player Career", icon: "jersey", testId: "sidebar-nav-player-career" },
      { screen: "myclub", label: "My Club", icon: "shield", testId: "sidebar-nav-myclub" },
      { screen: "online", label: "Online", icon: "online", testId: "sidebar-nav-online" },
      { screen: "challenge", label: "Challenge", icon: "trophy", testId: "sidebar-nav-challenge" },
      { screen: "training", label: "Latihan", icon: "training", testId: "sidebar-nav-training" },
      { screen: "watch", label: "Tonton", icon: "watch", testId: "sidebar-nav-watch" },
      { screen: "legends", label: "Legenda", icon: "star", testId: "sidebar-nav-legends" },
    ],
  },
  {
    title: "Sistem",
    items: [
      { screen: "load", label: "Load Game", icon: "load", testId: "sidebar-nav-load" },
      { screen: "legacy", label: "Mode Klasik", icon: "legacy", testId: "sidebar-nav-legacy" },
      { screen: "settings", label: "Pengaturan", icon: "settings", testId: "sidebar-nav-settings" },
      { screen: "profile", label: "Profil", icon: "profile", testId: "sidebar-nav-profile" },
    ],
  },
];

/**
 * Layar yang dihitung aktif di sidebar. Parent formal di screens.ts
 * berbeda untuk dua layar ini, tapi keputusan desain Gelombang 2:
 * dressing-room adalah bagian dari Karier Manajer (induknya
 * career-hub), dan career-wizard adalah langkah awal karier — keduanya
 * menyorot "Karier Manajer", bukan "Mode Permainan".
 */
const SIDEBAR_ACTIVE_PARENT: Partial<Record<GameScreen, GameScreen>> = {
  "dressing-room": "career-hub",
  "career-wizard": "career-hub",
};

export function sidebarActiveScreen(current: GameScreen): GameScreen {
  return SIDEBAR_ACTIVE_PARENT[current] ?? current;
}

/* ------------------------- item legacy ------------------------- */

export interface LegacySidebarItem {
  href: string;
  label: string;
  icon: SidebarIconKind;
  testId: string;
}

export interface LegacySidebarSection {
  title: string;
  items: LegacySidebarItem[];
}

/** Rel klasik yang sama dengan LEGACY_LINKS lama di GameLegacyWrapper,
 *  DITAMBAH /creator yang selama ini hilang dari rel. */
export const LEGACY_SIDEBAR_SECTIONS: readonly LegacySidebarSection[] = [
  {
    title: "Mode Klasik",
    items: [
      { href: "/play?shell=1", label: "Play Center", icon: "play", testId: "sidebar-legacy-play" },
      { href: "/career?shell=1", label: "Karier", icon: "career", testId: "sidebar-legacy-career" },
      { href: "/creator?shell=1", label: "Buat Pelatih", icon: "profile", testId: "sidebar-legacy-creator" },
    ],
  },
  {
    title: "Data & Latihan",
    items: [
      { href: "/squad?shell=1", label: "Skuad", icon: "users", testId: "sidebar-legacy-squad" },
      { href: "/players?shell=1", label: "Pemain", icon: "jersey", testId: "sidebar-legacy-players" },
      { href: "/tactics?shell=1", label: "Taktik", icon: "tactics", testId: "sidebar-legacy-tactics" },
      { href: "/training?shell=1", label: "Latihan", icon: "training", testId: "sidebar-legacy-training" },
      { href: "/saves?shell=1", label: "Save Game", icon: "load", testId: "sidebar-legacy-saves" },
    ],
  },
];

/* ------------------------- state collapse ------------------------- */

/** Mode rel: sidebar hanya selebar ikon (64px). True bila prop
 *  collapsed ATAU media query CSS yang memaksa rel cocok
 *  (≤1023px ATAU landscape pendek ≤480px — ambang yang sama dengan
 *  game-shell.css). Di jsdom (tanpa matchMedia) hanya prop yang
 *  berlaku. Dipakai pemicu seksi + panel slide-over ala FM27. */
function useRailMode(collapsed: boolean): boolean {
  const [mqRail, setMqRail] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia(
      "(max-width: 1023px), (max-height: 480px)",
    );
    const update = () => setMqRail(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return collapsed || mqRail;
}

export const SIDEBAR_COLLAPSED_KEY = "coachline:game:sidebar-collapsed";

/** State ciut/bentang sidebar, dipersist di localStorage. Inisialisasi
 *  di useEffect (bukan saat render) supaya SSR dan hydrasi pertama
 *  sama-sama "terbentang" — tidak ada hydration mismatch. */
export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
    } catch {
      // localStorage tak tersedia: abaikan, tetap terbentang.
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // abaikan — state tetap berubah di memori.
      }
      return next;
    });
  }, []);

  return { collapsed, toggle };
}

/* ------------------------- komponen ------------------------- */

export interface AppSidebarProps {
  variant?: "game" | "legacy";
  /** Layar aktif (variant game). */
  current?: GameScreen;
  /** Lompat layar via navigate() (variant game). */
  onNavigate?: (screen: GameScreen) => void;
  /** Pathname aktif, mis. "/squad" (variant legacy — diteruskan dari
   *  GameLegacyWrapper supaya komponen ini tidak memanggil
   *  usePathname sendiri dan tetap bisa diuji tanpa App Router). */
  activePath?: string | null;
  /** true = rail 64px (hanya berpengaruh ≥1024px; di bawah itu CSS
   *  memaksa rail apa pun nilai ini). */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function AppSidebar({
  variant = "game",
  current = "menu",
  onNavigate,
  activePath = null,
  collapsed = false,
  onToggleCollapse,
}: AppSidebarProps) {
  const active = variant === "game" ? sidebarActiveScreen(current) : null;
  const rail = useRailMode(collapsed);
  const isGameRail = variant === "game" && rail;
  // Panel slide-over seksi (mode rel): seksi yang sedang dibuka.
  const [openSection, setOpenSection] = useState<string | null>(null);
  // Mode terbentang: seksi yang diciutkan (default semua terbentang).
  const [collapsedSections, setCollapsedSections] = useState<
    ReadonlySet<string>
  >(new Set());
  const asideRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  // D9 (ROMBAK TOTAL): nav men-scroll tanpa indikator saat 16 item
  // tak muat (1280×800 terbentang). Ukur overflow nav dan tampilkan
  // strip "Gulir untuk lebih" bila masih ada item di bawah.
  const [canScrollDown, setCanScrollDown] = useState(false);
  const updateScrollHint = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    setCanScrollDown(
      nav.scrollHeight - nav.scrollTop - nav.clientHeight > 8,
    );
  }, []);
  // Ukur ulang saat isi nav berubah (seksi diciut/dibentang, flyout,
  // ganti variant) dan saat viewport berubah ukuran.
  useEffect(() => {
    updateScrollHint();
  }, [updateScrollHint, collapsedSections, openSection, isGameRail, variant]);
  useEffect(() => {
    window.addEventListener("resize", updateScrollHint);
    return () => window.removeEventListener("resize", updateScrollHint);
  }, [updateScrollHint]);

  // Tutup flyout saat Escape, atau klik di luar sidebar.
  useEffect(() => {
    if (!openSection) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenSection(null);
    };
    const onDown = (e: MouseEvent) => {
      const aside = asideRef.current;
      if (aside && !aside.contains(e.target as Node)) setOpenSection(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [openSection]);

  const toggleSection = useCallback(
    (title: string) => {
      if (isGameRail) {
        // Mode rel: pemicu membuka panel slide-over berisi item seksi.
        setOpenSection((prev) => (prev === title ? null : title));
        return;
      }
      // Mode terbentang: pemicu menciut/membentang seksi.
      setCollapsedSections((prev) => {
        const next = new Set(prev);
        if (next.has(title)) next.delete(title);
        else next.add(title);
        return next;
      });
    },
    [isGameRail],
  );

  const goToSectionItem = useCallback(
    (screen: GameScreen) => {
      setOpenSection(null);
      onNavigate?.(screen);
    },
    [onNavigate],
  );

  return (
    <aside
      ref={asideRef}
      className="cl-app-sidebar"
      data-testid="app-sidebar"
      data-variant={variant}
      data-collapsed={collapsed ? "true" : "false"}
      data-rail={isGameRail ? "true" : "false"}
      aria-label="Navigasi utama"
    >
      <div className="cl-app-sidebar-brand">
        <span className="cl-app-sidebar-logo" aria-hidden>
          CL
        </span>
        <span className="cl-app-sidebar-brand-text">
          Coach<span>line</span>
        </span>
      </div>

      {variant === "legacy" ? (
        <Link
          href="/"
          data-testid="back-to-title"
          className="cl-app-sidebar-back"
          title="Back to Title"
          aria-label="Back to Title"
          onClick={() => {
            // "Back to Title" HARUS mendarat di main menu — hapus layar
            // terakhir yang dipersist, kalau tidak boot "/" memulihkan
            // hub/layar terakhir dan tombol ini tidak pernah ke title.
            clearPersistedScreen();
          }}
        >
          <span className="cl-app-sidebar-item-icon" aria-hidden>
            ←
          </span>
          <span className="cl-app-sidebar-item-label">Back to Title</span>
        </Link>
      ) : null}

      <nav
        ref={navRef}
        className="cl-app-sidebar-nav"
        data-testid="app-sidebar-nav"
        onScroll={updateScrollHint}
        aria-label={
          variant === "legacy" ? "Navigasi mode klasik" : "Navigasi utama"
        }
      >
        {variant === "game"
          ? GAME_SIDEBAR_SECTIONS.map((section) => {
              const sectionOpen = openSection === section.title;
              const sectionCollapsed = collapsedSections.has(section.title);
              return (
                <div key={section.title} className="cl-app-sidebar-section">
                  {/* Pemicu seksi ala FM27: mode terbentang = judul +
                      chevron (klik = ciut/bentang seksi); mode rel =
                      ikon seksi (klik = panel slide-over berisi item
                      seksi). Judul <p> lama dipertahankan untuk mode
                      terbentang (aria-hidden, visual saja). */}
                  <button
                    type="button"
                    className="cl-app-sidebar-section-trigger"
                    data-testid={`sidebar-section-${section.title.toLowerCase()}`}
                    data-open={isGameRail && sectionOpen ? "true" : undefined}
                    aria-expanded={
                      isGameRail ? sectionOpen : !sectionCollapsed
                    }
                    aria-label={
                      isGameRail
                        ? `Buka menu ${section.title}`
                        : `${sectionCollapsed ? "Bentangkan" : "Ciutkan"} seksi ${section.title}`
                    }
                    title={section.title}
                    onClick={() => toggleSection(section.title)}
                  >
                    <span className="cl-app-sidebar-item-icon" aria-hidden>
                      <SidebarIcon kind={section.items[0].icon} />
                    </span>
                    <span className="cl-app-sidebar-item-label">
                      {section.title}
                    </span>
                    <span
                      className="cl-app-sidebar-section-chevron"
                      aria-hidden
                    >
                      {isGameRail
                        ? "›"
                        : sectionCollapsed
                          ? "▸"
                          : "▾"}
                    </span>
                  </button>
                  {sectionCollapsed && !isGameRail ? null : (
                    section.items.map((item) => {
                      const isActive = item.screen === active;
                      return (
                        <button
                          key={item.screen}
                          type="button"
                          className="cl-app-sidebar-item"
                          data-testid={item.testId}
                          data-active={isActive ? "true" : undefined}
                          aria-current={isActive ? "page" : undefined}
                          aria-label={item.label}
                          title={item.label}
                          onClick={() => onNavigate?.(item.screen)}
                        >
                          <span className="cl-app-sidebar-item-icon" aria-hidden>
                            <SidebarIcon kind={item.icon} />
                          </span>
                          <span className="cl-app-sidebar-item-label">
                            {item.label}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              );
            })
          : LEGACY_SIDEBAR_SECTIONS.map((section) => (
              <div key={section.title} className="cl-app-sidebar-section">
                <p className="cl-app-sidebar-section-title" aria-hidden>
                  {section.title}
                </p>
                {section.items.map((item) => {
                  const isActive =
                    activePath !== null &&
                    activePath === item.href.split("?")[0];
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="cl-app-sidebar-item"
                      data-testid={item.testId}
                      data-active={isActive ? "true" : undefined}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={item.label}
                      title={item.label}
                    >
                      <span className="cl-app-sidebar-item-icon" aria-hidden>
                        <SidebarIcon kind={item.icon} />
                      </span>
                      <span className="cl-app-sidebar-item-label">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))}
      </nav>

      {/* Panel slide-over seksi (mode rel saja): berisi item seksi yang
          pemicunya diklik. Item di sini memakai testid sendiri
          (sidebar-flyout-*) supaya testid nav utama tetap unik. */}
      {isGameRail && openSection
        ? (() => {
            const section = GAME_SIDEBAR_SECTIONS.find(
              (s) => s.title === openSection,
            );
            if (!section) return null;
            return (
              <div
                className="cl-app-sidebar-flyout cl-glass"
                role="menu"
                aria-label={`Menu ${section.title}`}
                data-testid="sidebar-flyout"
              >
                <p className="cl-app-sidebar-flyout-head">{section.title}</p>
                {section.items.map((item) => {
                  const isActive = item.screen === active;
                  return (
                    <button
                      key={item.screen}
                      type="button"
                      role="menuitem"
                      className="cl-app-sidebar-item"
                      data-testid={`sidebar-flyout-${item.screen}`}
                      data-active={isActive ? "true" : undefined}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={item.label}
                      title={item.label}
                      onClick={() => goToSectionItem(item.screen)}
                    >
                      <span className="cl-app-sidebar-item-icon" aria-hidden>
                        <SidebarIcon kind={item.icon} />
                      </span>
                      <span className="cl-app-sidebar-item-label">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()
        : null}

      {/* Indikator scroll D9: hanya bila masih ada item di bawah. */}
      {canScrollDown ? (
        <div
          className="cl-app-sidebar-scroll-hint"
          aria-hidden
          data-testid="sidebar-scroll-hint"
        >
          <span aria-hidden>↓</span> Gulir untuk lebih
        </div>
      ) : null}

      <button
        type="button"
        className="cl-app-sidebar-toggle"
        data-testid="sidebar-collapse"
        aria-label={collapsed ? "Bentangkan sidebar" : "Ciutkan sidebar"}
        aria-expanded={!collapsed}
        title={collapsed ? "Bentangkan sidebar" : "Ciutkan sidebar"}
        onClick={onToggleCollapse}
      >
        <span className="cl-app-sidebar-item-icon" aria-hidden>
          {collapsed ? "»" : "«"}
        </span>
        <span className="cl-app-sidebar-item-label">
          {collapsed ? "Bentangkan" : "Ciutkan"}
        </span>
      </button>
    </aside>
  );
}
