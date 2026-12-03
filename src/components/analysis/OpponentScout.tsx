// COACHLINE — OpponentScout (Wave B2-E, FM VIDEO REBUILD).
// Laporan scouting lawan bentuk landscape 3 kolom: kiri identitas lawan +
// filosofi + formasi; tengah pemain kunci + kecocokan taktik (perbandingan
// skuad sebagai bar); kanan rekomendasi (kekuatan/kelemahan/pola/counter).
// Presentational: menerima ScoutReport dari src/lib/engine/ai/scouting.ts.
// Semua angka overall/atribut adalah ESTIMASI GAME dan dilabel demikian;
// filosofi + formasi lawan yang berlabel "estimasi" ditandai lencana
// "Estimasi game" — jangan pernah disajikan sebagai fakta resmi klub.
import type { ScoutReport } from "@/lib/engine/ai";
import type { Club, PositionCode } from "@/lib/data/types";
import { StatBar } from "@/components/game/ui-kit";
import { ClubCrest } from "@/components/game/identity";
import { clubPalette } from "@/components/game/identity/club-palette";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatFixture } from "@/lib/game/format";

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

function isPositionCode(v: string): v is PositionCode {
  return v === "GK" || v === "DF" || v === "MF" || v === "FW";
}

function Crest({ name, size }: { name: string; size: number }) {
  const pal = clubPalette(name);
  return (
    <ClubCrest
      name={name}
      primary={pal.primary}
      secondary={pal.secondary}
      shape={pal.shape}
      pattern={pal.pattern}
      size={size}
    />
  );
}

export default function OpponentScout({
  report,
  homeClub,
  awayClub,
}: {
  report: ScoutReport;
  homeClub?: Club;
  awayClub?: Club;
}) {
  const p = report.opponentPhilosophy;
  const c = report.squadComparison;
  const opponentName = report.opponentClubName;
  return (
    <div className="space-y-4">
      {/* Kepala laporan */}
      <div className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
        <p className="text-xs font-semibold uppercase tracking-wider text-pitch-400">
          Laporan Scouting
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-2">
            <Crest name={report.homeClubName} size={44} />
            <span className="text-lg font-black text-white">{report.homeClubName}</span>
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-black text-zinc-200">VS</span>
          <span className="flex items-center gap-2">
            <Crest name={report.awayClubName} size={44} />
            <span className="text-lg font-black text-white">{report.awayClubName}</span>
          </span>
        </div>
        <h2 className="mt-3 text-2xl font-black tracking-tight">
          {formatFixture(report.homeClubName, report.awayClubName)}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Lawan yang dianalisis:{" "}
          <span className="font-semibold text-white">{opponentName}</span>{" "}
          · Formasi perkiraan{" "}
          <span className="font-semibold text-white">{report.opponentFormation}</span>{" "}
          <EstimateBadge />
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          {homeClub ? `${homeClub.name} · ${homeClub.stadium}` : ""}
          {homeClub && awayClub ? "  —  " : ""}
          {awayClub ? `${awayClub.name} · ${awayClub.stadium}` : ""}
        </p>
      </div>

      {/* Tiga kolom landscape */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {/* Kiri: identitas + filosofi */}
        <div className="space-y-4">
          <Section title="Identitas lawan">
            <div className="flex items-center gap-3">
              <Crest name={opponentName} size={56} />
              <div>
                <p className="font-black text-white">{opponentName}</p>
                <p className="text-sm text-zinc-400">
                  Formasi perkiraan {report.opponentFormation} <EstimateBadge />
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-pitch-600 px-3 py-1 text-sm font-bold text-white">
                {p.name}
              </span>
              {report.opponentPhilosophySource === "estimasi" && <EstimateBadge />}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              {p.shortDescription}
            </p>
            <p className="mt-2 text-xs text-zinc-400">
              Build-up:{" "}
              {p.buildUp === "short" ? "pendek" : p.buildUp === "long" ? "panjang" : "campuran"}{" "}
              · Distribusi kiper:{" "}
              {p.gkDistribution === "short" ? "pendek" : p.gkDistribution === "long" ? "panjang" : "campuran"}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.traits.map((t) => (
                <span key={t} className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-zinc-300">
                  {t}
                </span>
              ))}
            </div>
          </Section>

          <Section title="Filosofi lawan">
            <div>
              <p className="font-semibold text-zinc-200">Saat menguasai bola</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">{p.inPossession}</p>
            </div>
            <div className="mt-3">
              <p className="font-semibold text-zinc-200">Saat kehilangan bola</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">{p.outOfPossession}</p>
            </div>
          </Section>
        </div>

        {/* Tengah: pemain kunci + kecocokan taktik */}
        <div className="space-y-4">
          <Section title="Pemain kunci lawan">
            <ul className="divide-y divide-white/10">
              {report.keyPlayers.map((pl) => (
                <li key={pl.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                  <PlayerAvatar
                    name={pl.name}
                    playerId={pl.id}
                    position={isPositionCode(pl.position) ? pl.position : undefined}
                    size={40}
                  />
                  <div className="min-w-0 flex-1">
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
                    <span className="ml-1 text-[10px] font-normal text-zinc-400">est.</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-zinc-500">
              Overall dan catatan pemain adalah estimasi game, bukan rating resmi.
            </p>
          </Section>

          <Section title="Perbandingan skuad lawan">
            <div className="space-y-3">
              <StatBar label="Rata-rata overall" value={c.avgOverall} display={String(c.avgOverall)} />
              <StatBar label="Lini serang" value={c.attackAvg} display={String(c.attackAvg)} />
              <StatBar label="Lini tengah" value={c.midfieldAvg} display={String(c.midfieldAvg)} />
              <StatBar label="Lini bertahan" value={c.defenseAvg} display={String(c.defenseAvg)} />
              <StatBar label="Kiper utama" value={c.gkOverall} display={String(c.gkOverall)} />
              <StatBar label="Ancaman bola mati" value={c.setPieceThreat} display={`${c.setPieceThreat}/100`} />
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              Sayap terkuat:{" "}
              <span className="font-semibold text-white">
                {c.strongestFlank === "left" ? "kiri" : c.strongestFlank === "right" ? "kanan" : "seimbang"}
              </span>{" "}
              <EstimateBadge />
            </p>
          </Section>
        </div>

        {/* Kanan: rekomendasi */}
        <div className="space-y-4">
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
          <Section title="Pola permainan">
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
              {report.patterns.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-zinc-500">
              Pola diturunkan dari filosofi lawan dan data skuad — estimasi game, bukan analisis pertandingan nyata.
            </p>
          </Section>
          <Section title="Saran counter-taktik">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
              {report.counterTactics.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </Section>
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Dibuat {new Date(report.generatedAt).toLocaleString("id-ID")} ·
        Filosofi, formasi perkiraan, dan pola adalah estimasi game.
      </p>
    </div>
  );
}
