// COACHLINE — Play Center: kanvas 2D top-down.
//
// Menampilkan keadaan NYATA dari MatchState engine live (posisi pemain
// + bola, koordinat kontrak 105 x 68) — bukan animasi dekoratif.
// Mode "prematch": menampilkan susunan awal dari formasi (dipakai saat
// engine belum tersedia).
//
// Wave B2-D: pemain digambar sebagai TOKEN KIT bernomor (lingkaran warna
// tim + nomor punggung putih), bukan titik warna; nama belakang
// DIJEPIT di dalam kanvas (tidak pernah terpotong di tepi — cacat audit
// "dya", "Slo…"); garis lapangan lengkap (busur penalti, titik tengah,
// busur sudut).
"use client";

import { useEffect, useRef } from "react";
import type { MatchState } from "@/app/play/types";
import { usePitchFit } from "@/components/direct/pitchFit";

const PITCH_W = 840;
const PITCH_H = 544;

export interface PrematchDot {
  x: number; // 0–105
  y: number; // 0–68
  team: 0 | 1;
  label: string;
  /** Nomor punggung (bila ada) — ditampilkan di dalam token. */
  number?: number | null;
}

const HOME_COLOR = "#38bdf8";
const AWAY_COLOR = "#f87171";

function drawPitch(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Rumput belang
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#15803d" : "#166534";
    ctx.fillRect((w / 10) * i, 0, w / 10, h);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  // Garis luar
  ctx.strokeRect(4, 4, w - 8, h - 8);
  // Garis tengah + lingkaran tengah + titik tengah
  ctx.beginPath();
  ctx.moveTo(w / 2, 4);
  ctx.lineTo(w / 2, h - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 3, 0, Math.PI * 2);
  ctx.fill();
  // Kotak penalti kiri & kanan
  const boxW = w * 0.16;
  const boxH = h * 0.55;
  ctx.strokeRect(4, (h - boxH) / 2, boxW, boxH);
  ctx.strokeRect(w - 4 - boxW, (h - boxH) / 2, boxW, boxH);
  const sixW = w * 0.06;
  const sixH = h * 0.3;
  ctx.strokeRect(4, (h - sixH) / 2, sixW, sixH);
  ctx.strokeRect(w - 4 - sixW, (h - sixH) / 2, sixW, sixH);
  // Titik penalti + busur penalti
  for (const side of [0, 1] as const) {
    const px = side === 0 ? 4 + w * 0.11 : w - 4 - w * 0.11;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(px, h / 2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const r = Math.min(w, h) * 0.12;
    ctx.arc(px, h / 2, r, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Busur sudut (r 1 m)
  const cr = (w / 105) * 1;
  for (const [cx, cy, a0, a1] of [
    [4, 4, 0, Math.PI / 2],
    [w - 4, 4, Math.PI / 2, Math.PI],
    [4, h - 4, -Math.PI / 2, 0],
    [w - 4, h - 4, Math.PI, (Math.PI * 3) / 2],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(cr, 6), a0, a1);
    ctx.stroke();
  }
}

export default function PitchCanvas({
  state,
  prematch,
  homeName,
  awayName,
  numbers,
  /** Batas tinggi area lapangan (CSS). Default muat di viewport — kanvas
      840x544 tidak boleh lebih tinggi dari layar (bug "lapangan
      nge-zoom" di 844x390). Layar laga live boleh memberi budget lebih
      ketat lewat prop ini. */
  fitHeight = "min(72dvh, 544px)",
}: {
  /** State live dari engine (null = belum ada engine). */
  state?: MatchState | null;
  /** Susunan awal untuk mode prematch (posisi formasi, 0–105 / 0–68). */
  prematch?: PrematchDot[];
  homeName: string;
  awayName: string;
  /** Nomor punggung per ID pemain (dari skuad nyata). */
  numbers?: Map<string, number | null>;
  fitHeight?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Fit muat-penuh: kanvas dibatasi lebar DAN tinggi wrapper — seluruh
  // lapangan + semua token + nama selalu terlihat utuh.
  const { wrapRef, size: fitSize } = usePitchFit(PITCH_W, PITCH_H);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    drawPitch(ctx, w, h);

    // Token kit: lingkaran warna tim + nomor/posisi di tengah + nama
    // belakang yang DIJEPIT di dalam kanvas (tidak pernah terpotong di tepi).
    //
    // Label NAMA dipisah dari gambar token (dua pass): pass 1 menggambar
    // semua token, pass 2 menempatkan nama dengan DECLUTTER v2 (Polish-1).
    // v1 (8 kandidat + fallback "posisi atas") GAGAL bila dua token
    // berimpit — semua kandidat bertabrakan dan fallback menggambar nama
    // tepat di atas nama/token lain. v2: token yang bertumpukan
    // DIPISAHKAN dulu (lihat di bawah), lalu 16 kandidat + garis
    // penghubung + fallback luas-tumpukan-terkecil.
    //
    // Akarnya di prematch: formasi cermin menaruh gelandang tengah kedua
    // tim di titik yang sama/persis berdekatan — terukur di screenshot
    // prematch 844x390, token Merino 23 (biru) dan Chiesa 14 (merah)
    // berpusat hanya 20 px berjauhan (r token 12 px), dan 4-4-2 lawan
    // 4-4-2 berimpit PERSIS (slot cermin yang sama). Duel di laga live
    // menumpuk token dengan cara yang sama.
    interface PlacedToken {
      cx: number;
      cy: number;
      color: string;
      inside: string;
      surname?: string;
      isBall?: boolean;
      isGk?: boolean;
      hasBall?: boolean;
    }
    const tokens: PlacedToken[] = [];
    const token = (
      x105: number,
      y68: number,
      color: string,
      opts: {
        inside: string;
        surname?: string;
        isBall?: boolean;
        isGk?: boolean;
        hasBall?: boolean;
      },
    ) => {
      // Jepit pusat token agar lingkaran + cincin pembawa bola (r 17)
      // tak pernah terpotong tepi.
      const cx = Math.min(w - 18, Math.max(18, (x105 / 105) * w));
      const cy = Math.min(h - 18, Math.max(18, (y68 / 68) * h));
      tokens.push({ cx, cy, color, ...opts });
    };

    const surnameOf = (name: string) => name.split(" ").slice(-1)[0];

    if (state) {
      for (const p of state.players) {
        const num = numbers?.get(p.id);
        token(p.x, p.y, p.team === 0 ? HOME_COLOR : AWAY_COLOR, {
          inside:
            num !== undefined && num !== null ? String(num) : p.position,
          surname: surnameOf(p.name),
          isGk: p.position === "GK",
          hasBall: p.hasBall,
        });
      }
      token(state.ball.x, state.ball.y, "#ffffff", { inside: "", isBall: true });
    } else if (prematch) {
      for (const d of prematch) {
        token(d.x, d.y, d.team === 0 ? HOME_COLOR : AWAY_COLOR, {
          inside:
            d.number !== undefined && d.number !== null
              ? String(d.number)
              : d.label,
          surname: d.label,
          isGk: d.label === "GK",
        });
      }
      token(52.5, 34, "#ffffff", { inside: "", isBall: true });
    }

    // Polish-1 — PISAHKAN TOKEN YANG BERTUMPUKAN sebelum menggambar.
    // Declutter label saja tidak bisa memperbaiki token yang saling
    // menutupi: dorong pusat token berpasangan hingga berjarak >= 25 px
    // (diameter 24 + 1) dengan iterasi deterministik; geseran maks
    // ~13 px (~1,6 m di skala kanvas) — pergeseran skematik ala peta,
    // posisi engine tidak diubah. Bola (r 5) dikecualikan: ia tidak
    // mendorong pemain.
    const MIN_DIST = 25;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i].isBall) continue;
        for (let j = i + 1; j < tokens.length; j++) {
          if (tokens[j].isBall) continue;
          const a = tokens[i];
          const b = tokens[j];
          let dx = b.cx - a.cx;
          let dy = b.cy - a.cy;
          const d = Math.hypot(dx, dy);
          if (d >= MIN_DIST) continue;
          moved = true;
          if (d < 0.5) {
            // Berimpit persis: pisahkan vertikal (deterministik — token
            // yang lebih dulu digambar ke atas, yang kemudian ke bawah).
            dx = 0;
            dy = 1;
          } else {
            dx /= d;
            dy /= d;
          }
          const push = (MIN_DIST - d) / 2;
          a.cx -= dx * push;
          a.cy -= dy * push;
          b.cx += dx * push;
          b.cy += dy * push;
          a.cx = Math.min(w - 18, Math.max(18, a.cx));
          a.cy = Math.min(h - 18, Math.max(18, a.cy));
          b.cx = Math.min(w - 18, Math.max(18, b.cx));
          b.cy = Math.min(h - 18, Math.max(18, b.cy));
        }
      }
      if (!moved) break;
    }

    // Pass 1 — semua token.
    for (const t of tokens) {
      // Bayangan lembut di bawah token.
      ctx.beginPath();
      ctx.ellipse(t.cx, t.cy + 9, 11, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fill();
      if (t.hasBall) {
        ctx.beginPath();
        ctx.arc(t.cx, t.cy, 17, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(t.cx, t.cy, t.isBall ? 5 : 12, 0, Math.PI * 2);
      ctx.fillStyle = t.color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = t.isGk ? "#facc15" : "rgba(0,0,0,0.55)";
      ctx.stroke();
      if (!t.isBall) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t.inside, t.cx, t.cy + 0.5);
      }
    }

    // Pass 2 — nama dengan declutter v2 (Polish-1): 16 kandidat
    // (dekat/jauh/sangat jauh + diagonal + sisi), garis penghubung bila
    // label jauh dari tokennya, urutan prioritas (pembawa bola dulu),
    // dan bila TIDAK ADA kandidat yang bersih, pilih kandidat dengan
    // luas tumpukan TERKECIL — bukan lagi menumpuk buta di posisi atas.
    interface LabelRect { x0: number; y0: number; x1: number; y1: number }
    const placed: LabelRect[] = [];
    // Rintangan: lingkaran semua token (sebagai kotak + margin) agar
    // nama tak pernah menutupi nomor pemain lain. Posisi token yang
    // dipakai adalah posisi SETELAH pemisahan di atas.
    const tokenRects: LabelRect[] = tokens.map((t) => ({
      x0: t.cx - 14,
      y0: t.cy - 14,
      x1: t.cx + 14,
      y1: t.cy + 14,
    }));
    const overlapArea = (r: LabelRect, ignore?: LabelRect) => {
      let area = 0;
      for (const o of [...placed, ...tokenRects]) {
        if (o === ignore) continue;
        const ix = Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0);
        const iy = Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0);
        if (ix > 0 && iy > 0) area += ix * iy;
      }
      return area;
    };
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labeled = tokens
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.surname)
      .sort(
        (a, b) =>
          Number(b.t.hasBall ?? false) - Number(a.t.hasBall ?? false) ||
          a.i - b.i,
      );
    for (const { t, i } of labeled) {
      const surname = t.surname as string;
      const tw = ctx.measureText(surname).width;
      const ownRect = tokenRects[i];
      const half = tw / 2;
      const candidates: Array<[number, number]> = [
        [0, -20],
        [0, 22],
        [0, -34],
        [0, 36],
        [0, -48],
        [0, 50],
        [-(half + 16), -20],
        [half + 16, -20],
        [-(half + 16), 22],
        [half + 16, 22],
        [-(half + 14), -34],
        [half + 14, -34],
        [-(half + 14), 36],
        [half + 14, 36],
        [-(half + 30), -20],
        [half + 30, -20],
      ];
      let best: { r: LabelRect; dx: number; dy: number; area: number } | null = null;
      for (const [dx, dy] of candidates) {
        const lx = Math.min(w - half - 4, Math.max(half + 4, t.cx + dx));
        const ly = Math.min(h - 6, Math.max(10, t.cy + dy));
        const r: LabelRect = { x0: lx - half, y0: ly - 6, x1: lx + half, y1: ly + 6 };
        const area = overlapArea(r, ownRect);
        if (area === 0) {
          best = { r, dx, dy, area };
          break;
        }
        if (!best || area < best.area) best = { r, dx, dy, area };
      }
      // Kandidat tidak kosong, jadi best selalu terisi.
      const chosen = (best as NonNullable<typeof best>).r;
      placed.push(chosen);
      const lx = (chosen.x0 + chosen.x1) / 2;
      const ly = (chosen.y0 + chosen.y1) / 2;
      // Garis penghubung bila label jauh dari tokennya — tanpa ini
      // label jauh tidak jelas milik token mana.
      const far =
        Math.abs((best as NonNullable<typeof best>).dx) > half + 10 ||
        Math.abs((best as NonNullable<typeof best>).dy) >= 34;
      if (far) {
        const edgeY = t.cy + (ly < t.cy ? -13 : 13);
        const edgeX =
          t.cx +
          (Math.abs((best as NonNullable<typeof best>).dx) > half + 10
            ? lx < t.cx
              ? -13
              : 13
            : 0);
        ctx.beginPath();
        ctx.moveTo(edgeX, edgeY);
        ctx.lineTo(lx, ly + (ly < t.cy ? 7 : -7));
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
      ctx.strokeText(surname, lx, ly);
      ctx.fillStyle = "#fff";
      ctx.fillText(surname, lx, ly);
    }
  }, [state, prematch, numbers]);

  // Wrapper fit: tinggi dibatasi (fitHeight) + kanvas diukur agar muat
  // penuh di dalamnya. Sebelum pengukuran pertama, kanvas memakai
  // batas CSS murni (maxWidth/maxHeight 100% + aspect-ratio) — BUKAN
  // `width: 100%` yang sempat menampilkan kanvas 812×526 (lebih lebar
  // dari viewport 390) sebelum ResizeObserver jalan (cacat D2).
  const fitted = fitSize && fitSize.width > 0 && fitSize.height > 0;
  return (
    <div>
      <div
        ref={wrapRef}
        data-testid="pitch-fit-wrap"
        className="flex w-full items-center justify-center overflow-hidden rounded-xl"
        style={{ height: fitHeight, background: "#166534" }}
      >
        <canvas
          ref={canvasRef}
          width={840}
          height={544}
          style={
            fitted
              ? { width: fitSize.width, height: fitSize.height }
              : {
                  width: "auto",
                  height: "auto",
                  maxWidth: "100%",
                  maxHeight: "100%",
                  aspectRatio: "840 / 544",
                }
          }
          className="block shrink-0 rounded-xl"
          role="img"
          aria-label={`Lapangan pertandingan ${homeName} melawan ${awayName}`}
          data-testid="pitch-canvas"
        />
      </div>
      <p className="mt-2 flex justify-between text-xs text-zinc-400">
        <span>
          <span className="text-sky-400">●</span> {homeName}
        </span>
        <span>
          <span className="text-red-400">●</span> {awayName}
        </span>
      </p>
    </div>
  );
}
