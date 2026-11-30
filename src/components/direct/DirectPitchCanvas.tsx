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
    // Gawang (mulut 7,32 m).
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(
      toX(gx) - (dir > 0 ? 2 : 0),
      toY(34 - 3.66),
      2,
      7.32 * scale,
    );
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
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
          ctx.fillText("OFFSIDE", toX(line) + 6, toY(2));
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
        // Nama pemain aktif.
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,0.7)";
        ctx.lineWidth = 3;
        const label = `${p.name} · ${p.position}`;
        ctx.strokeText(label, px, py - r - 14);
        ctx.fillText(label, px, py - r - 14);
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

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="h-auto w-full rounded-xl"
        role="img"
        aria-label={`Lapangan Direct Play ${homeName} melawan ${awayName}`}
        data-testid="direct-pitch-canvas"
      />
      <p className="mt-2 flex justify-between text-xs text-zinc-400">
        <span>
          <span className="text-sky-400">●</span> {homeName} (kamu)
        </span>
        <span>
          <span className="text-red-400">●</span> {awayName}
        </span>
      </p>
    </div>
  );
}
