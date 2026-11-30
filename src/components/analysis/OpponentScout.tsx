// COACHLINE — OpponentScout: tampilan laporan scouting lawan (Gelombang 2).
//
// Presentational: menerima ScoutReport dari src/lib/engine/ai/scouting.ts.
// Semua angka overall/atribut adalah ESTIMASI GAME dan dilabel demikian;
// filosofi + formasi lawan yang berlabel "estimasi" ditandai lencana
// "Estimasi game" — jangan pernah disajikan sebagai fakta resmi klub.

import type { ScoutReport } from "@/lib/engine/ai";

function EstimateBadge() {
  return (
    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
      Estimasi game
    </span>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
      <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function OpponentScout({ report }: { report: ScoutReport }) {
  const p = report.opponentPhilosophy;
  const c = report.squadComparison;
  return (
    <div className="space-y-4">
      {/* Kepala laporan */}
      <div className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
        <p className="text-xs font-semibold uppercase tracking-wider text-pitch-400">
          Laporan Scouting
        </p>
        <h2 className="mt-1 text-2xl font-black tracking-tight">
          {report.homeClubName} vs {report.awayClubName}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Lawan yang dianalisis:{" "}
          <span className="font-semibold text-white">
            {report.opponentClubName}
          </span>{" "}
          · Formasi perkiraan{" "}
          <span className="font-semibold text-white">
            {report.opponentFormation}
          </span>{" "}
          <EstimateBadge />
        </p>
      </div>

      {/* Filosofi */}
      <Section title="Filosofi lawan">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-pitch-600 px-3 py-1 text-sm font-bold text-white">
            {p.name}
          </span>
          {report.opponentPhilosophySource === "estimasi" && (
            <EstimateBadge />
          )}
          <span className="text-xs text-zinc-400">
            Build-up:{" "}
            {p.buildUp === "short"
              ? "pendek"
              : p.buildUp === "long"
                ? "panjang"
                : "campuran"}{" "}
            · Distribusi kiper:{" "}
            {p.gkDistribution === "short"
              ? "pendek"
              : p.gkDistribution === "long"
                ? "panjang"
                : "campuran"}
          </span>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-zinc-300">
          {p.shortDescription}
        </p>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="font-semibold text-zinc-200">Saat menguasai bola</p>
            <p className="mt-1 leading-relaxed text-zinc-400">
              {p.inPossession}
            </p>
          </div>
          <div>
            <p className="font-semibold text-zinc-200">Saat kehilangan bola</p>
            <p className="mt-1 leading-relaxed text-zinc-400">
              {p.outOfPossession}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.traits.map((t) => (
            <span
              key={t}
              className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-zinc-300"
            >
              {t}
            </span>
          ))}
        </div>
      </Section>

      {/* Pemain kunci */}
      <Section title="Pemain kunci lawan">
        <ul className="divide-y divide-white/10">
          {report.keyPlayers.map((pl) => (
            <li key={pl.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div>
                <p className="font-semibold text-white">
                  {pl.name}{" "}
                  <span className="text-xs font-normal text-zinc-400">
                    {pl.detail} · {pl.position}
                  </span>
                </p>
                <p className="text-sm text-zinc-400">{pl.note}</p>
              </div>
              <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-sm font-bold">
                {pl.overall}
                <span className="ml-1 text-[10px] font-normal text-zinc-400">
                  est.
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">
          Overall dan catatan pemain adalah estimasi game, bukan rating
          resmi.
        </p>
      </Section>

      {/* Perbandingan skuad */}
      <Section title="Perbandingan skuad lawan">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {[
            ["Rata-rata overall", c.avgOverall],
            ["Lini serang", c.attackAvg],
            ["Lini tengah", c.midfieldAvg],
            ["Lini bertahan", c.defenseAvg],
            ["Kiper utama", c.gkOverall],
            ["Ancaman bola mati", `${c.setPieceThreat}/100`],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-xl bg-white/5 px-3 py-2">
              <dt className="text-xs text-zinc-400">{label}</dt>
              <dd className="mt-0.5 text-lg font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-zinc-400">
          Sayap terkuat:{" "}
          <span className="font-semibold text-white">
            {c.strongestFlank === "left"
              ? "kiri"
              : c.strongestFlank === "right"
                ? "kanan"
                : "seimbang"}
          </span>{" "}
          <EstimateBadge />
        </p>
      </Section>

      {/* Kekuatan / kelemahan */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Section title="Kekuatan">
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
            {report.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Section>
        <Section title="Kelemahan">
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
            {report.weaknesses.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Section>
      </div>

      {/* Pola */}
      <Section title="Pola permainan">
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
          {report.patterns.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">
          Pola diturunkan dari filosofi lawan dan data skuad — estimasi
          game, bukan analisis pertandingan nyata.
        </p>
      </Section>

      {/* Counter-taktik */}
      <Section title="Saran counter-taktik">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
          {report.counterTactics.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </Section>

      <p className="text-xs text-zinc-500">
        Dibuat {new Date(report.generatedAt).toLocaleString("id-ID")} ·
        Filosofi, formasi perkiraan, dan pola adalah estimasi game.
      </p>
    </div>
  );
}
