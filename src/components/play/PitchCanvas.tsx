// COACHLINE — Play Center: kanvas 2D top-down (jembatan sementara).
//
// Menampilkan keadaan NYATA dari MatchState engine live (posisi pemain
// + bola, koordinat kontrak 105 x 68) — bukan animasi dekoratif. Sampai
// agen Matchday 3D Gelombang 2 menggantinya dengan stadion 3D.
// Mode "prematch": menampilkan susunan awal dari formasi (dipakai saat
// engine belum tersedia) — diberi label jelas di halaman match.
"use client";

import { useEffect, useRef } from "react";
import type { MatchState } from "@/app/play/types";

export interface PrematchDot {
  x: number; // 0–105
  y: number; // 0–68
  team: 0 | 1;
  label: string;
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
  // Garis tengah + lingkaran tengah
  ctx.beginPath();
  ctx.moveTo(w / 2, 4);
  ctx.lineTo(w / 2, h - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  // Kotak penalti kiri & kanan
  const boxW = w * 0.16;
  const boxH = h * 0.55;
  ctx.strokeRect(4, (h - boxH) / 2, boxW, boxH);
  ctx.strokeRect(w - 4 - boxW, (h - boxH) / 2, boxW, boxH);
  const sixW = w * 0.06;
  const sixH = h * 0.3;
  ctx.strokeRect(4, (h - sixH) / 2, sixW, sixH);
  ctx.strokeRect(w - 4 - sixW, (h - sixH) / 2, sixW, sixH);
  // Titik penalti
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(4 + w * 0.11, h / 2, 3, 0, Math.PI * 2);
  ctx.arc(w - 4 - w * 0.11, h / 2, 3, 0, Math.PI * 2);
  ctx.fill();
}

export default function PitchCanvas({
  state,
  prematch,
  homeName,
  awayName,
}: {
  /** State live dari engine (null = belum ada engine). */
  state?: MatchState | null;
  /** Susunan awal untuk mode prematch (posisi formasi, 0–105 / 0–68). */
  prematch?: PrematchDot[];
  homeName: string;
  awayName: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    drawPitch(ctx, w, h);

    const dot = (
      x105: number,
      y68: number,
      color: string,
      label: string,
      isBall: boolean,
    ) => {
      const cx = (x105 / 105) * w;
      const cy = (y68 / 68) * h;
      ctx.beginPath();
      ctx.arc(cx, cy, isBall ? 5 : 8, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#00000088";
      ctx.stroke();
      if (!isBall) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, cx, cy - 11);
      }
    };

    if (state) {
      for (const p of state.players) {
        dot(
          p.x,
          p.y,
          p.team === 0 ? HOME_COLOR : AWAY_COLOR,
          p.name.split(" ").slice(-1)[0],
          false,
        );
        if (p.hasBall) {
          ctx.beginPath();
          ctx.arc((p.x / 105) * w, (p.y / 68) * h, 12, 0, Math.PI * 2);
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      dot(state.ball.x, state.ball.y, "#ffffff", "", true);
    } else if (prematch) {
      for (const d of prematch) {
        dot(d.x, d.y, d.team === 0 ? HOME_COLOR : AWAY_COLOR, d.label, false);
      }
      dot(52.5, 34, "#ffffff", "", true);
    }
  }, [state, prematch]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={840}
        height={544}
        className="h-auto w-full rounded-xl"
        role="img"
        aria-label={`Lapangan pertandingan ${homeName} melawan ${awayName}`}
        data-testid="pitch-canvas"
      />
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
