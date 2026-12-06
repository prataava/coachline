// COACHLINE — Ikon SVG kecil untuk layar sisa (ROMBAK TOTAL, Agen R).
//
// Mengganti glyph teks sebagai ikon (slop S7: ✓/★/⚠/○/▶/⏸/⏮/⏭/ⓘ/↻)
// di file-file Agen R dengan SVG inline (stroke currentColor, 24×24).
// Tidak ada dependensi baru; dipakai lewat nama komponen saja.
"use client";

type IconProps = {
  size?: number;
  className?: string;
  /** Judul aksesibel (opsional); default aria-hidden. */
  label?: string;
};

function Svg({
  size = 16,
  className,
  label,
  children,
  filled = false,
}: IconProps & { children: React.ReactNode; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={filled ? undefined : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      style={{ flex: "none", verticalAlign: "-3px" }}
    >
      {children}
    </svg>
  );
}

/** Centang (pengganti glyph "✓"). */
export function RCheck(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 12.5l5 5L20 6.5" />
    </Svg>
  );
}

/** Lingkaran kosong (pengganti glyph "○"). */
export function RCircle(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
    </Svg>
  );
}

/** Segitiga putar (pengganti glyph "▶"). */
export function RPlay(props: IconProps) {
  return (
    <Svg {...props} filled>
      <path d="M8 5.5v13l11-6.5z" />
    </Svg>
  );
}

/** Jeda dua bilah (pengganti glyph "⏸"). */
export function RPause(props: IconProps) {
  return (
    <Svg {...props} filled>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </Svg>
  );
}

/** Segitiga peringatan + tanda seru (pengganti glyph "⚠"). */
export function RWarning(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5L22 20H2z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.5h.01" />
    </Svg>
  );
}

/** Lingkaran info (pengganti glyph "ⓘ"). */
export function RInfo(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 7.5h.01" />
    </Svg>
  );
}

/** Panah melingkar muat ulang (pengganti glyph "↻"). */
export function RRestart(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 3v5h-5" />
    </Svg>
  );
}

/** Chevron kiri (pengganti glyph "⏮" / "‹"). */
export function RChevronLeft(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15 5l-7 7 7 7" />
    </Svg>
  );
}

/** Chevron kanan (pengganti glyph "⏭" / "›"). */
export function RChevronRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  );
}
