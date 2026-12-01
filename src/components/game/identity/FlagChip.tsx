// COACHLINE shared identity — FlagChip.
// Bendera negara sebagai chip SVG/CSS geometris SEDERHANA dari kode ISO —
// TIDAK hotlink gambar bendera eksternal, TIDAK memakai aset FM/EA.
// Desain disederhanakan (garis, salib, lingkaran, segitiga); lambang rumit
// (mis. garuda/elang) sengaja tidak digambar — chip hanya memberi isyarat
// warna + bentuk negara. Kode tak dikenal: fallback chip huruf kode.
// Usage:
//   <FlagChip code="BR" name="Brasil" />
"use client";

import React from "react";

type FlagDesign =
  | { kind: "horizontal"; colors: string[] }
  | { kind: "vertical"; colors: string[] }
  | { kind: "cross"; bg: string; cross: string }
  | { kind: "circle"; bg: string; circle: string }
  | { kind: "triangle"; bg: string; triangle: string; side?: "left" | "right" }
  | { kind: "saltire"; bg: string; saltire: string };

const FLAGS: Record<string, FlagDesign> = {
  // Garis horizontal
  DE: { kind: "horizontal", colors: ["#000000", "#dd0000", "#ffce00"] },
  NL: { kind: "horizontal", colors: ["#ae1c28", "#ffffff", "#21468b"] },
  FR: { kind: "vertical", colors: ["#0055a4", "#ffffff", "#ef4135"] },
  IT: { kind: "vertical", colors: ["#009246", "#ffffff", "#ce2b37"] },
  ES: { kind: "horizontal", colors: ["#aa151b", "#f1bf00", "#aa151b"] },
  BE: { kind: "vertical", colors: ["#000000", "#fdda24", "#ef3340"] },
  IE: { kind: "vertical", colors: ["#169b62", "#ffffff", "#ff883e"] },
  CI: { kind: "vertical", colors: ["#f77f00", "#ffffff", "#009e60"] },
  NG: { kind: "vertical", colors: ["#008751", "#ffffff", "#008751"] },
  AR: { kind: "horizontal", colors: ["#74acdf", "#ffffff", "#74acdf"] },
  UY: { kind: "horizontal", colors: ["#ffffff", "#0038a8", "#ffffff", "#0038a8", "#ffffff"] },
  CO: { kind: "horizontal", colors: ["#fcd116", "#fcd116", "#003893", "#ce1126"] },
  ID: { kind: "horizontal", colors: ["#ff0000", "#ffffff"] },
  PL: { kind: "horizontal", colors: ["#ffffff", "#dc143c"] },
  UA: { kind: "horizontal", colors: ["#005bbb", "#ffd500"] },
  SE: { kind: "cross", bg: "#006aa7", cross: "#fecc00" },
  DK: { kind: "cross", bg: "#c60c30", cross: "#ffffff" },
  NO: { kind: "cross", bg: "#ba0c2f", cross: "#ffffff" },
  FI: { kind: "cross", bg: "#ffffff", cross: "#002f6c" },
  GB: { kind: "saltire", bg: "#012169", saltire: "#ffffff" },
  HR: { kind: "horizontal", colors: ["#ff0000", "#ffffff", "#171796"] },
  RS: { kind: "horizontal", colors: ["#c6363c", "#0c4076", "#ffffff"] },
  SI: { kind: "horizontal", colors: ["#ffffff", "#0000ff", "#ff0000"] },
  BG: { kind: "horizontal", colors: ["#ffffff", "#00966e", "#d62612"] },
  HU: { kind: "horizontal", colors: ["#cd2a3e", "#ffffff", "#436f4d"] },
  RO: { kind: "vertical", colors: ["#002b7f", "#fcd116", "#ce1126"] },
  GR: { kind: "cross", bg: "#0d5eaf", cross: "#ffffff" },
  TR: { kind: "circle", bg: "#e30a17", circle: "#ffffff" },
  JP: { kind: "circle", bg: "#ffffff", circle: "#bc002d" },
  KR: { kind: "circle", bg: "#ffffff", circle: "#cd2e3a" },
  EG: { kind: "horizontal", colors: ["#ce1126", "#ffffff", "#000000"] },
  GH: { kind: "horizontal", colors: ["#ce1126", "#fcd116", "#006b3f"] },
  SN: { kind: "vertical", colors: ["#00853f", "#fdef42", "#e31b23"] },
  CM: { kind: "vertical", colors: ["#007a5e", "#ce1126", "#fcd116"] },
  MA: { kind: "circle", bg: "#c1272d", circle: "#006c35" },
  DZ: { kind: "vertical", colors: ["#006233", "#ffffff"] },
  TN: { kind: "circle", bg: "#e70013", circle: "#ffffff" },
  CL: { kind: "triangle", bg: "#ffffff", triangle: "#0039a6", side: "left" },
  PE: { kind: "vertical", colors: ["#d91023", "#ffffff", "#d91023"] },
  VE: { kind: "horizontal", colors: ["#fcd116", "#003893", "#ce1126"] },
  EC: { kind: "horizontal", colors: ["#ffdd00", "#ffdd00", "#034ea2", "#ed0000"] },
  PY: { kind: "horizontal", colors: ["#d52b1e", "#ffffff", "#0038a8"] },
  BO: { kind: "horizontal", colors: ["#d52b1e", "#fcd116", "#007934"] },
  AU: { kind: "saltire", bg: "#00247d", saltire: "#ffffff" },
  NZ: { kind: "saltire", bg: "#00247d", saltire: "#ffffff" },
  CA: { kind: "vertical", colors: ["#ff0000", "#ffffff", "#ff0000"] },
  US: { kind: "horizontal", colors: ["#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234"] },
  MX: { kind: "vertical", colors: ["#006847", "#ffffff", "#ce1126"] },
  PT: { kind: "vertical", colors: ["#046a38", "#da291c"] },
  AT: { kind: "horizontal", colors: ["#ed2939", "#ffffff", "#ed2939"] },
  CZ: { kind: "triangle", bg: "#ffffff", triangle: "#11457e", side: "left" },
  SK: { kind: "horizontal", colors: ["#ffffff", "#0b4ea2", "#ee1c25"] },
  CH: { kind: "cross", bg: "#da291c", cross: "#ffffff" },
  IS: { kind: "cross", bg: "#02529b", cross: "#ffffff" },
  AL: { kind: "circle", bg: "#e41e20", circle: "#000000" },
  MK: { kind: "circle", bg: "#d20000", circle: "#ffe600" },
  IL: { kind: "horizontal", colors: ["#ffffff", "#0038b8", "#ffffff"] },
  SA: { kind: "horizontal", colors: ["#006c35", "#ffffff", "#006c35"] },
  AE: { kind: "vertical", colors: ["#ff0000", "#00732f"] },
  QA: { kind: "horizontal", colors: ["#ffffff", "#8a1538"] },
  IR: { kind: "horizontal", colors: ["#239f40", "#ffffff", "#da0001"] },
  IQ: { kind: "horizontal", colors: ["#ce1126", "#ffffff", "#000000"] },
  CN: { kind: "circle", bg: "#de2910", circle: "#ffde00" },
  IN: { kind: "horizontal", colors: ["#ff9933", "#ffffff", "#138808"] },
  TH: { kind: "horizontal", colors: ["#a51931", "#f4f5f8", "#2d2a4a", "#f4f5f8", "#a51931"] },
  VN: { kind: "circle", bg: "#da251d", circle: "#ffff00" },
  MY: { kind: "horizontal", colors: ["#cc0001", "#ffffff", "#cc0001", "#ffffff", "#cc0001"] },
  SG: { kind: "horizontal", colors: ["#ef3340", "#ffffff"] },
  PH: { kind: "triangle", bg: "#0038a8", triangle: "#ffffff", side: "left" },
  BR: { kind: "circle", bg: "#009b3a", circle: "#fedf00" },
  AO: { kind: "horizontal", colors: ["#ce1126", "#000000"] },
  ZM: { kind: "vertical", colors: ["#198a00", "#ef7d00"] },
  KE: { kind: "horizontal", colors: ["#000000", "#922529", "#006341"] },
};

export function FlagChip({
  code,
  name,
  size = 22,
  testId,
}: {
  code: string;
  name?: string;
  size?: number;
  testId?: string;
}) {
  const upper = code.trim().toUpperCase();
  const design = FLAGS[upper];
  const w = size;
  const h = Math.round(size * 0.72);
  const label = name ? `Bendera ${name}` : `Bendera ${upper}`;

  if (!design) {
    return (
      <span
        className="gk-flag"
        role="img"
        aria-label={label}
        data-testid={testId}
        style={{
          width: w,
          height: h,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#33413a",
          color: "#fff",
          fontSize: Math.max(8, Math.round(size * 0.36)),
          fontWeight: 800,
        }}
      >
        {upper.slice(0, 2)}
      </span>
    );
  }

  return (
    <svg
      className="gk-flag"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      data-testid={testId}
    >
      {design.kind === "horizontal" &&
        design.colors.map((c, i) => (
          <rect
            key={i}
            x={0}
            y={(h / design.colors.length) * i}
            width={w}
            height={h / design.colors.length}
            fill={c}
          />
        ))}
      {design.kind === "vertical" &&
        design.colors.map((c, i) => (
          <rect
            key={i}
            x={(w / design.colors.length) * i}
            y={0}
            width={w / design.colors.length}
            height={h}
            fill={c}
          />
        ))}
      {design.kind === "cross" && (
        <>
          <rect width={w} height={h} fill={design.bg} />
          <rect x={w * 0.36} y={0} width={w * 0.16} height={h} fill={design.cross} />
          <rect x={0} y={h * 0.4} width={w} height={h * 0.2} fill={design.cross} />
        </>
      )}
      {design.kind === "circle" && (
        <>
          <rect width={w} height={h} fill={design.bg} />
          <circle cx={w / 2} cy={h / 2} r={h * 0.28} fill={design.circle} />
        </>
      )}
      {design.kind === "triangle" && (
        <>
          <rect width={w} height={h} fill={design.bg} />
          <polygon
            points={design.side === "left" ? `0,0 0,${h} ${w * 0.55},${h / 2}` : `${w},0 ${w},${h} ${w * 0.45},${h / 2}`}
            fill={design.triangle}
          />
        </>
      )}
      {design.kind === "saltire" && (
        <>
          <rect width={w} height={h} fill={design.bg} />
          <line x1={0} y1={0} x2={w} y2={h} stroke={design.saltire} strokeWidth={Math.max(2, h * 0.14)} />
          <line x1={w} y1={0} x2={0} y2={h} stroke={design.saltire} strokeWidth={Math.max(2, h * 0.14)} />
        </>
      )}
    </svg>
  );
}
