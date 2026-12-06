// COACHLINE — Direct Play: kanvas pertandingan 2D top-down (milik DIRECT-PLAY).
//
// BUKAN PitchCanvas milik Play Center — kanvas ini punya indikator
// pemain aktif (lingkaran + panah arah), garis offside, dan kamera
// 6 mode. Semua yang digambar berasal dari MatchState nyata tiap frame;
// tidak ada animasi dekoratif. Jembatan ke stadion 3D Gelombang 2.
"use client";

import { useEffect, useMemo, useRef } from "react";
import type { MatchState } from "@/lib/engine/live/types";
import {
  computeCameraView,
  type CameraSettings,
} from "@/lib/direct/camera";
import { offsideLine } from "@/lib/direct/input";
import { usePitchFit } from "./pitchFit";

const HOME_COLOR = "#38bdf8";
const AWAY_COLOR = "#f87171";
const W = 1050;
const H = 680;

function drawPitch(
  ctx: CanvasRenderingContext2D,
  toX: (x: number) => number,
  toY: (y: number) => number,
  scale: number,
) {
  const x0 = toX(0);
  const y0 = toY(0);
  const w = 105 * scale;
  const h = 68 * scale;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#15803d" : "#166534";
    ctx.fillRect(x0 + (w / 10) * i, y0, w / 10, h);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = Math.max(1.5, scale * 0.12);
  ctx.strokeRect(x0, y0, w, h);
  ctx.beginPath();
  ctx.moveTo(toX(52.5), y0);
  ctx.lineTo(toX(52.5), y0 + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(toX(52.5), toY(34), 9.15 * scale, 0, Math.PI * 2);
  ctx.stroke();
  // Kotak penalti + kotak 6 yard + titik penalti + busur.
  for (const side of [0, 1] as const) {
    const gx = side === 0 ? 0 : 105;
    const dir = side === 0 ? 1 : -1;
    const bx0 = Math.min(toX(gx), toX(gx + dir * 16.5));
    const by0 = toY(34 - 20.16);
    ctx.strokeRect(bx0, by0, 16.5 * scale, 40.32 * scale);
    const sx0 = Math.min(toX(gx), toX(gx + dir * 5.5));
    ctx.strokeRect(sx0, toY(34 - 9.16), 5.5 * scale, 18.32 * scale);
    ctx.beginPath();
    ctx.arc(toX(gx + dir * 11), toY(34), 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fill();
    // Busur penalti (r 9,15 m dari titik penalti).
    ctx.beginPath();
    ctx.arc(
      toX(gx + dir * 11),
      toY(34),
      9.15 * scale,
      side === 0 ? -0.93 : Math.PI - 0.93,
      side === 0 ? 0.93 : Math.PI + 0.93,
    );
    ctx.stroke();
    // Gawang (mulut 7,32 m).
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(
      toX(gx) - (dir > 0 ? 2 : 0),
      toY(34 - 3.66),
      2,
      7.32 * scale,
    );
  }
  // Titik tengah.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(toX(52.5), toY(34), 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Busur sudut (r 1 m).
  for (const [cx, cy, a0, a1] of [
    [0, 0, 0, Math.PI / 2],
    [105, 0, Math.PI / 2, Math.PI],
    [0, 68, -Math.PI / 2, 0],
    [105, 68, Math.PI, (Math.PI * 3) / 2],
  ] as const) {
    ctx.beginPath();
    ctx.arc(toX(cx), toY(cy), Math.max(scale, 4), a0, a1);
    ctx.stroke();
  }
  // Titik sudut.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const [cx, cy] of [
    [0, 0],
    [105, 0],
    [0, 68],
    [105, 68],
  ] as const) {
    ctx.beginPath();
    ctx.arc(toX(cx), toY(cy), 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export default function DirectPitchCanvas({
  state,
  controlledId,
  numbers,
  camera,
  attackDir,
  homeName,
  awayName,
  /** Batas tinggi area lapangan (CSS). Default muat di viewport: kanvas
      1050x680 tidak boleh lebih tinggi dari layar — ini perbaikan bug
      "lapangan nge-zoom" (844x390: dulu 546px, kini dibatasi tinggi). */
  fitHeight = "min(72dvh, 680px)",
}: {
  state: MatchState | null;
  controlledId: string | null;
  /** Nomor punggung per ID pemain (dari skuad nyata; kosong = tampilkan posisi). */
  numbers: Map<string, number | null>;
  camera: CameraSettings;
  /** Arah serang tim home: +1 = menyerang +x, -1 = menyerang -x. */
  attackDir: 1 | -1;
  homeName: string;
  awayName: string;
  fitHeight?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Fit muat-penuh: kanvas dibatasi lebar DAN tinggi wrapper (bukan
  // hanya lebar) — seluruh lapangan + semua token + label selalu
  // terlihat utuh, tanpa zoom/overflow.
  const { wrapRef, size: fitSize } = usePitchFit(W, H);
  // Kamera dihaluskan (lerp) agar tidak melompat tiap frame; kecepatan
  // lerp mengikuti sensitivitas kamera.
  const smoothRef = useRef<{ x: number; y: number } | null>(null);

  const focus = useMemo(() => {
    if (!state) return { x: 52.5, y: 34 };
    const c = state.players.find((p) => p.id === controlledId);
    return c ? { x: c.x, y: c.y } : { x: state.ball.x, y: state.ball.y };
  }, [state, controlledId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ball = state
      ? { x: state.ball.x, y: state.ball.y, speed: Math.hypot(state.ball.vx, state.ball.vy) }
      : { x: 52.5, y: 34, speed: 0 };
    const target = computeCameraView(camera, focus, ball, W, H);
    // Smoothing: lerp pusat kamera (kecuali broadcast/tactical yang statis).
    const alpha =
      camera.mode === "broadcast" || camera.mode === "tactical"
        ? 1
        : 0.08 + camera.sensitivity * 0.5;
    const prev = smoothRef.current ?? { x: target.centerX, y: target.centerY };
    const cx = prev.x + (target.centerX - prev.x) * alpha;
    const cy = prev.y + (target.centerY - prev.y) * alpha;
    smoothRef.current = { x: cx, y: cy };
    const scale = target.scale;
    const toX = (x: number) => (x - cx) * scale + W / 2;
    const toY = (y: number) => (y - cy) * scale + H / 2;

    ctx.clearRect(0, 0, W, H);
    // Latar di luar lapangan.
    ctx.fillStyle = "#052e16";
    ctx.fillRect(0, 0, W, H);
    drawPitch(ctx, toX, toY, scale);

    if (!state) return;

    // Kotak label OFFSIDE (bila digambar) — dipakai sebagai rintangan
    // saat menempatkan label pemain aktif di bawah.
    let offsideRect: { x0: number; y0: number; x1: number; y1: number } | null = null;

    // Garis offside: hanya bila tim yang menguasai bola berada di paruh lawan.
    const owner = state.ball.ownerId
      ? state.players.find((p) => p.id === state.ball.ownerId)
      : undefined;
    if (owner) {
      const dir: 1 | -1 = owner.team === 0 ? attackDir : (-attackDir as 1 | -1);
      const inOppHalf =
        dir > 0 ? state.ball.x > 52.5 : state.ball.x < 52.5;
      if (inOppHalf) {
        const line = offsideLine(state, owner.team, dir);
        if (line !== null) {
          ctx.save();
          ctx.strokeStyle = "rgba(251,191,36,0.9)";
          ctx.setLineDash([8, 6]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(toX(line), toY(0));
          ctx.lineTo(toX(line), toY(68));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#fbbf24";
          ctx.font = "bold 12px sans-serif";
          ctx.textAlign = "left";
          // Label OFFSIDE dijepit agar tak pernah keluar kanvas.
          const offX = Math.min(toX(line) + 6, W - 70);
          const offLX = Math.max(4, offX);
          const offW = ctx.measureText("OFFSIDE").width;
          offsideRect = { x0: offLX, y0: toY(2) - 12, x1: offLX + offW, y1: toY(2) + 3 };
          ctx.fillText("OFFSIDE", offLX, toY(2));
          ctx.restore();
        }
      }
    }

    // Pemain.
    for (const p of state.players) {
      const px = toX(p.x);
      const py = toY(p.y);
      const r = Math.max(8, scale * 0.85);
      const isActive = p.id === controlledId;
      if (isActive) {
        ctx.beginPath();
        ctx.arc(px, py, r + 6, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = p.team === 0 ? HOME_COLOR : AWAY_COLOR;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = p.position === "GK" ? "#facc15" : "#00000088";
      ctx.stroke();
      const num = numbers.get(p.id);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, r)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        num !== undefined && num !== null ? String(num) : p.position,
        px,
        py + 0.5,
      );
      // Panah arah untuk pemain aktif (arah gerak, atau arah serang bila diam).
      if (isActive) {
        const fx = Math.abs(p.vx) + Math.abs(p.vy) > 0.5 ? p.vx : p.team === 0 ? attackDir : -attackDir;
        const fy = Math.abs(p.vx) + Math.abs(p.vy) > 0.5 ? p.vy : 0;
        const len = Math.hypot(fx, fy) || 1;
        const ax = (fx / len) * (r + 22);
        const ay = (fy / len) * (r + 22);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + ax, py + ay);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.stroke();
        const ang = Math.atan2(ay, ax);
        ctx.beginPath();
        ctx.moveTo(px + ax, py + ay);
        ctx.lineTo(px + ax - 10 * Math.cos(ang - 0.45), py + ay - 10 * Math.sin(ang - 0.45));
        ctx.lineTo(px + ax - 10 * Math.cos(ang + 0.45), py + ay - 10 * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fillStyle = "#facc15";
        ctx.fill();
        // Nama pemain aktif — dijepit di dalam kanvas (tidak pernah
        // terpotong di tepi); bila dekat tepi atas, pindah ke bawah token.
        // Declutter v2 (Polish-1): 12 kandidat (dekat/jauh/sangat jauh +
        // diagonal + sisi, diskalakan radius token yang ikut zoom
        // kamera), garis penghubung bila label jauh, dan bila TIDAK ADA
        // kandidat yang bersih, pilih kandidat dengan luas tumpukan
        // TERKECIL — v1 hanya punya 6 kandidat dan fallback-nya
        // menumpuk buta di posisi atas (bertindih token/lawan saat duel).
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,0.7)";
        ctx.lineWidth = 3;
        const label = `${p.name} · ${p.position}`;
        const lw = ctx.measureText(label).width;
        const obstacles: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
        for (const q of state.players) {
          if (q.id === p.id) continue;
          const qx = toX(q.x);
          const qy = toY(q.y);
          const qr = Math.max(8, scale * 0.85);
          obstacles.push({ x0: qx - qr - 2, y0: qy - qr - 2, x1: qx + qr + 2, y1: qy + qr + 2 });
        }
        if (offsideRect) obstacles.push(offsideRect);
        const labelOverlap = (x0: number, y0: number, x1: number, y1: number) => {
          let area = 0;
          for (const o of obstacles) {
            const ix = Math.min(x1, o.x1) - Math.max(x0, o.x0);
            const iy = Math.min(y1, o.y1) - Math.max(y0, o.y0);
            if (ix > 0 && iy > 0) area += ix * iy;
          }
          return area;
        };
        const aboveDy = -(r + 14);
        const belowDy = r + 20;
        const farAboveDy = -(r + 28);
        const farBelowDy = r + 34;
        const sideDx = lw / 2 + r + 8;
        const candidates: Array<[number, number]> = [
          [0, aboveDy],
          [0, belowDy],
          [0, farAboveDy],
          [0, farBelowDy],
          [-sideDx, aboveDy],
          [sideDx, aboveDy],
          [-sideDx, belowDy],
          [sideDx, belowDy],
          [-sideDx, farAboveDy],
          [sideDx, farAboveDy],
          [-sideDx, farBelowDy],
          [sideDx, farBelowDy],
        ];
        let bestLabel: { x: number; y: number; dx: number; dy: number; area: number } | null = null;
        for (const [dx, dy] of candidates) {
          const lx = Math.min(W - lw / 2 - 6, Math.max(lw / 2 + 6, px + dx));
          const ly = Math.min(H - 8, Math.max(12, py + dy));
          const area = labelOverlap(lx - lw / 2, ly - 8, lx + lw / 2, ly + 8);
          if (area === 0) {
            bestLabel = { x: lx, y: ly, dx, dy, area };
            break;
          }
          if (!bestLabel || area < bestLabel.area) bestLabel = { x: lx, y: ly, dx, dy, area };
        }
        // Kandidat tidak kosong, jadi bestLabel selalu terisi.
        const picked = bestLabel as NonNullable<typeof bestLabel>;
        const labelX = picked.x;
        const labelY = picked.y;
        // Garis penghubung bila label jauh dari tokennya.
        if (Math.abs(picked.dx) > lw / 2 || Math.abs(picked.dy) > r + 20) {
          const edgeY = py + (labelY < py ? -(r + 2) : r + 2);
          const edgeX =
            px + (Math.abs(picked.dx) > lw / 2 ? (labelX < px ? -(r + 2) : r + 2) : 0);
          ctx.beginPath();
          ctx.moveTo(edgeX, edgeY);
          ctx.lineTo(labelX, labelY + (labelY < py ? 9 : -9));
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.strokeStyle = "rgba(0,0,0,0.7)";
          ctx.lineWidth = 3;
        }
        ctx.strokeText(label, labelX, labelY);
        ctx.fillText(label, labelX, labelY);
      }
      // Cincin kuning kecil pada pembawa bola (bila bukan pemain aktif).
      if (p.hasBall && !isActive) {
        ctx.beginPath();
        ctx.arc(px, py, r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(250,204,21,0.7)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Bola (bayangan + bola; ketinggian z mengangkat gambar bola).
    const bx = toX(state.ball.x);
    const by = toY(state.ball.y);
    ctx.beginPath();
    ctx.ellipse(bx, by, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fill();
    const lift = state.ball.z * scale * 0.9;
    ctx.beginPath();
    ctx.arc(bx, by - lift, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#00000088";
    ctx.stroke();
  }, [state, controlledId, numbers, camera, attackDir, focus]);

  // Wrapper fit: tinggi dibatasi (fitHeight) + kanvas diukur agar muat
  // penuh di dalamnya — lebar saja tidak cukup (penyebab zoom lama).
  // Sebelum pengukuran pertama, kanvas memakai batas CSS murni
  // (maxWidth/maxHeight 100% + aspect-ratio) — BUKAN `width: 100%`
  // yang sempat menampilkan kanvas selebar wadah (812px di viewport
  // 390) sebelum ResizeObserver jalan (cacat D2/D3).
  const fitted = fitSize && fitSize.width > 0 && fitSize.height > 0;
  return (
    <div>
      <div
        ref={wrapRef}
        data-testid="pitch-fit-wrap"
        className="flex w-full items-center justify-center overflow-hidden rounded-xl"
        style={{ height: fitHeight, background: "#052e16" }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          style={
            fitted
              ? { width: fitSize.width, height: fitSize.height }
              : {
                  width: "auto",
                  height: "auto",
                  maxWidth: "100%",
                  maxHeight: "100%",
                  aspectRatio: "1050 / 680",
                }
          }
          className="block shrink-0 rounded-xl"
          role="img"
          aria-label={`Lapangan Direct Play ${homeName} melawan ${awayName}`}
          data-testid="direct-pitch-canvas"
        />
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-zinc-400">
        <span className="min-w-0 break-words">
          <span className="text-sky-400">●</span> {homeName} (kamu)
        </span>
        <span className="min-w-0 break-words text-right">
          <span className="text-red-400">●</span> {awayName}
        </span>
      </p>
    </div>
  );
}
