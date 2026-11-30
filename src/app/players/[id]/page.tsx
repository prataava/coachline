// COACHLINE — Profil Detail Pemain (Impl-3).
// Identitas, atribut lengkap (grafik batang + angka, label "Estimasi
// game"), info karier (nilai game), kondisi, rekomendasi pengembangan,
// dan sumber data + tanggal verifikasi. ID tak dikenal → halaman
// penjelasan, bukan halaman kosong.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getClub, getLeagues, getPlayerById } from "@/lib/data/loader";
import { loadCareer } from "@/lib/store/career-store";
import type { Club, League, Player } from "@/lib/data/types";
import PlayerAvatar from "@/components/PlayerAvatar";
import {
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_LABELS,
  POSITION_LABELS,
  effectiveAttributes,
  effectiveCondition,
  formatAge,
  formatDateId,
  formatEuro,
  recommendedDrills,
} from "@/lib/data/player-query";

function AttributeBar({ label, value, gain }: { label: string; value: number; gain?: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-36 shrink-0 truncate text-sm text-[var(--cl-text-2)]" title={label}>
        {label}
      </span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--cl-surface-3)]">
        <div
          className="h-full rounded-full bg-pitch-500"
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-white">
        {value}
      </span>
      {gain ? (
        <span className="w-10 shrink-0 text-right text-xs font-bold text-[var(--cl-pitch-bright)]" title="Kenaikan dari latihan">
          +{gain}
        </span>
      ) : (
        <span className="w-10 shrink-0" />
      )}
    </div>
  );
}

export default function PlayerDetailPage() {
  const params = useParams();
  const id = typeof params.id === "string" ? decodeURIComponent(params.id) : "";

  // Pemain lengkap dimuat lazy (fetch file liga) — bukan impor statis.
  const [player, setPlayer] = useState<Player | null>(null);
  const [club, setClub] = useState<Club | undefined>(undefined);
  const [league, setLeague] = useState<League | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const career = useMemo(() => loadCareer(), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setPlayer(null);
    (async () => {
      try {
        const found = await getPlayerById(id);
        if (cancelled) return;
        setPlayer(found ?? null);
        if (found) {
          const [foundClub, leagues] = await Promise.all([
            found.clubId ? getClub(found.clubId) : Promise.resolve(undefined),
            getLeagues(),
          ]);
          if (cancelled) return;
          setClub(foundClub);
          setLeague(
            found.leagueId
              ? leagues.find((l) => l.id === found.leagueId)
              : undefined,
          );
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal memuat profil pemain.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <main className="cl-fade-up mx-auto max-w-3xl px-4 py-10">
        <p className="cl-eyebrow">Profil Pemain</p>
        <h1 className="cl-display mt-2 text-4xl">Memuat Profil Pemain…</h1>
        <p className="mt-3 text-[var(--cl-text-2)]">
          Data pemain sedang dimuat dari database musim 2026/27.
        </p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="cl-fade-up mx-auto max-w-3xl px-4 py-10">
        <p className="cl-eyebrow">Profil Pemain</p>
        <h1 className="cl-display mt-2 text-4xl">Profil Gagal Dimuat</h1>
        <p className="mt-3 text-[var(--cl-text-2)]">{loadError}</p>
        <div className="mt-6">
          <Link
            href="/players"
            className="cl-btn-primary"
          >
            Kembali ke Database Pemain
          </Link>
        </div>
      </main>
    );
  }

  if (!player) {
    return (
      <main className="cl-fade-up mx-auto max-w-3xl px-4 py-10">
        <p className="cl-eyebrow">Profil Pemain</p>
        <h1 className="cl-display mt-2 text-4xl">Pemain Tidak Ditemukan</h1>
        <p className="mt-3 text-[var(--cl-text-2)]">
          Tidak ada pemain dengan ID{" "}
          <code className="rounded bg-[var(--cl-surface-2)] px-2 py-0.5 text-sm text-[var(--cl-pitch-bright)]">
            {id || "(kosong)"}
          </code>{" "}
          di database COACHLINE.
        </p>
        <p className="mt-2 text-sm text-[var(--cl-text-2)]">
          Kemungkinan penyebabnya: tautan sudah kedaluwarsa, ID salah ketik,
          atau pemain tersebut belum masuk dalam 13 liga terverifikasi musim
          2026/27. Database ini hanya berisi pemain yang sudah diriset dan
          terverifikasi — pemain yang belum terverifikasi tidak ditampilkan.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/players"
            className="cl-btn-primary"
          >
            Kembali ke Database Pemain
          </Link>
          <Link
            href="/squad"
            className="cl-btn-ghost"
          >
            Lihat Skuad Saya
          </Link>
        </div>
      </main>
    );
  }

  const dev = career?.playerDevelopment[player.id];
  const attrs = effectiveAttributes(player, dev);
  const condition = effectiveCondition(player, dev);
  const drills = recommendedDrills(player, dev);
  const inMySquad = career?.contract.clubId === player.clubId;
  const isStarter = inMySquad && Object.values(career?.lineup ?? {}).includes(player.id);
  const isBench = inMySquad && (career?.bench ?? []).includes(player.id);
  const gains = dev?.attributeGains ?? {};
  const simulated = player.provenance.isSimulated;

  return (
    <main className="cl-fade-up mx-auto max-w-6xl px-4 py-6">
      <Link href="/players" className="text-sm font-semibold text-[var(--cl-pitch-bright)] hover:text-[var(--cl-pitch-bright)]">
        ← Kembali ke Database Pemain
      </Link>

      {/* Identitas */}
      <p className="cl-eyebrow mt-4">Profil Pemain · Musim 2026/27</p>
      <section className="cl-card-static mt-3 p-5">
        <div className="flex flex-wrap items-start gap-5">
          <PlayerAvatar name={player.name} position={player.position} size={96} showNote />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="cl-display text-4xl sm:text-[2.75rem]">{player.name}</h1>
              {simulated && (
                <span className="rounded-md bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-400">
                  SIMULASI — data belum terverifikasi
                </span>
              )}
              {isStarter && (
                <span className="rounded-md bg-pitch-500/15 px-2 py-1 text-xs font-bold text-[var(--cl-pitch-bright)]">
                  Starter di skuad saya
                </span>
              )}
              {isBench && (
                <span className="rounded-md bg-sky-500/15 px-2 py-1 text-xs font-bold text-sky-300">
                  Cadangan di skuad saya
                </span>
              )}
            </div>
            <p className="mt-1 text-[var(--cl-text-2)]">
              {player.detail} · {POSITION_LABELS[player.position]}
              {player.number !== null ? ` · Nomor punggung ${player.number}` : " · Nomor punggung tidak tercatat"}
            </p>
            <p className="text-[var(--cl-text-2)]">
              {club?.name ?? "Tanpa klub"}
              {league ? ` · ${league.name} (${league.country}, ${league.season})` : ""}
            </p>
            <div className="mt-3 grid max-w-xl grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                <p className="text-xs text-[var(--cl-text-2)]">Umur</p>
                <p className="font-bold text-white">{formatAge(player.age)}</p>
              </div>
              <div className="rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                <p className="text-xs text-[var(--cl-text-2)]">Kewarganegaraan</p>
                <p className="font-bold text-white">{player.nationality || "Tidak tersedia"}</p>
              </div>
              <div className="rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                <p className="text-xs text-[var(--cl-text-2)]">Tanggal lahir</p>
                <p className="font-bold text-white">{player.dob ? formatDateId(player.dob) : "Tidak tersedia"}</p>
              </div>
              <div className="rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                <p className="text-xs text-[var(--cl-text-2)]">Klub</p>
                <p className="font-bold text-white">{club?.name ?? "—"}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Tinggi, berat badan, dan kaki dominan belum tersedia di data
              riset musim 2026/27 — tidak ditampilkan agar tidak dikarang.
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-pitch-600 bg-[var(--cl-surface-2)] px-5 py-4 text-center">
            <p className="text-xs font-semibold text-[var(--cl-text-2)]">Overall</p>
            <p className="cl-display cl-num text-5xl text-[var(--cl-pitch-bright)]">{player.overall}</p>
            <p className="mt-1 text-xs text-[var(--cl-text-2)]">Potensi {player.potential}</p>
            <p className="mt-1 text-[11px] text-[var(--cl-text-3)]">Estimasi game, bukan data resmi</p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {/* Atribut */}
        <section className="cl-card-static p-5 lg:col-span-2">
          <h2 className="text-lg font-bold text-white">Atribut Pemain</h2>
          <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
            Semua atribut 1–99 adalah <strong className="text-[var(--cl-text)]">estimasi game</strong>, bukan data
            resmi. Nilai dengan tanda + adalah kenaikan dari latihan di karier
            Anda (atribut efektif = dasar + kenaikan).
          </p>
          {ATTRIBUTE_GROUPS.filter(
            (g) => player.position === "GK" || g.title !== "Kiper",
          ).map((group) => (
            <div key={group.title} className="mt-5">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--cl-pitch-bright)]">
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.keys
                  .filter((k) => typeof attrs[k] === "number")
                  .map((k) => (
                    <AttributeBar
                      key={k}
                      label={ATTRIBUTE_LABELS[k]}
                      value={attrs[k] as number}
                      gain={gains[k]}
                    />
                  ))}
              </div>
            </div>
          ))}
        </section>

        <div className="space-y-5">
          {/* Info karier (nilai game) */}
          <section className="cl-card-static p-5">
            <h2 className="text-lg font-bold text-white">Info Karier</h2>
            <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
              Nilai di bawah ini adalah nilai game (estimasi), bukan data resmi.
            </p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Nilai pasar</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.marketValue)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Gaji (per tahun)</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.salary)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Overall</dt><dd className="font-bold tabular-nums text-white">{player.overall} (estimasi game)</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Potensi</dt><dd className="font-bold tabular-nums text-white">{player.potential} (estimasi game)</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Durasi kontrak</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--cl-text-2)]">Status transfer</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
            </dl>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Statistik musim, riwayat transfer, dan riwayat cedera belum
              tersedia untuk musim 2026/27 — akan ditampilkan setelah ada
              sumber terverifikasi atau provider yang terkonfigurasi.
            </p>
          </section>

          {/* Kondisi */}
          <section className="cl-card-static p-5">
            <h2 className="text-lg font-bold text-white">Kondisi Saat Ini</h2>
            {dev ? (
              <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
                Kondisi di karier Anda (berubah lewat latihan dan pertandingan).
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
                Kondisi awal game. Setelah pemain masuk karier Anda, kondisi
                berubah lewat latihan dan pertandingan.
              </p>
            )}
            <div className="mt-3 space-y-2">
              {(
                [
                  ["Kebugaran", condition.fitness],
                  ["Moral", condition.morale],
                  ["Ketajaman", condition.sharpness],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--cl-text-2)]">{label}</span>
                    <span className="font-bold tabular-nums text-white">{value}/100</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--cl-surface-3)]">
                    <div
                      className={`h-full rounded-full ${value >= 70 ? "bg-pitch-500" : value >= 45 ? "bg-amber-400" : "bg-red-400"}`}
                      style={{ width: `${value}%` }}
                    />
                  </div>
                </div>
              ))}
              {dev?.fatigue !== undefined && (
                <p className="pt-1 text-sm text-[var(--cl-text-2)]">Kelelahan: <strong className="text-white">{dev.fatigue}/100</strong></p>
              )}
              {dev?.injuryWeeksLeft !== undefined && dev.injuryWeeksLeft > 0 && (
                <p className="text-sm font-semibold text-red-400">
                  Cedera — absen {dev.injuryWeeksLeft} minggu lagi.
                </p>
              )}
              {(!dev?.injuryWeeksLeft || dev.injuryWeeksLeft === 0) && (
                <p className="pt-1 text-sm text-[var(--cl-pitch-bright)]">Fit — tidak ada cedera tercatat.</p>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Rekomendasi pengembangan */}
      <section className="mt-5 cl-card-static p-5">
        <h2 className="text-lg font-bold text-white">Rekomendasi Pengembangan</h2>
        <p className="mt-0.5 text-sm text-[var(--cl-text-2)]">
          Drill yang disarankan berdasarkan posisi ({player.detail}) dan
          atribut terlemah pemain. Latihan ini tersedia di menu Latihan dan
          berdampak nyata pada atribut, kebugaran, dan ketajaman.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {drills.map((d, i) => (
            <article key={d.id} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--cl-pitch-bright)]">
                Prioritas {i + 1} · {d.focus}
              </p>
              <h3 className="mt-1 font-bold text-white">{d.name}</h3>
              <p className="mt-1 text-sm text-[var(--cl-text-2)]">{d.description}</p>
              <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                Melatih: {d.attributes.map((k) => ATTRIBUTE_LABELS[k]).join(", ")}
              </p>
              <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                Rata-rata atribut yang dilatih: {d.trainedAverage} (estimasi game)
                {d.coversWeakest.length > 0 &&
                  ` · menutup kelemahan: ${d.coversWeakest.map((k) => ATTRIBUTE_LABELS[k]).join(", ")}`}
              </p>
            </article>
          ))}
        </div>
        <div className="mt-4">
          <Link
            href="/training"
            className="cl-btn-primary"
          >
            Buka Jadwal Latihan
          </Link>
        </div>
      </section>

      {/* Provenance */}
      <section className="mt-5 cl-card-static p-5">
        <h2 className="text-lg font-bold text-white">Sumber Data</h2>
        <p className="mt-2 text-sm text-[var(--cl-text-2)]">{player.provenance.source}</p>
        <p className="mt-1 text-sm text-[var(--cl-text-2)]">
          Terverifikasi: <strong className="text-[var(--cl-text)]">{formatDateId(player.provenance.asOf)}</strong>
          {player.provenance.sourceUrl && (
            <>
              {" · "}
              <a
                href={player.provenance.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[var(--cl-pitch-bright)] underline hover:text-[var(--cl-pitch-bright)]"
              >
                Buka sumber
              </a>
            </>
          )}
        </p>
        {club && (
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            Klub: {club.name} — sumber: {club.provenance.source} · diverifikasi{" "}
            {formatDateId(club.provenance.asOf)}
          </p>
        )}
        <p className="mt-2 text-xs text-[var(--cl-text-3)]">
          Fakta pemain (nama, posisi, klub, nomor, kewarganegaraan, tanggal
          lahir) berasal dari riset manual musim 2026/27. Rating, atribut,
          nilai pasar, dan gaji adalah estimasi game yang dihitung dari
          liga dan umur pemain, bukan data resmi.
        </p>
      </section>
    </main>
  );
}
