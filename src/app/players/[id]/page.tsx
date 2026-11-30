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
      <span className="w-36 shrink-0 truncate text-sm text-zinc-300" title={label}>
        {label}
      </span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-night-600">
        <div
          className="h-full rounded-full bg-pitch-500"
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-white">
        {value}
      </span>
      {gain ? (
        <span className="w-10 shrink-0 text-right text-xs font-bold text-pitch-400" title="Kenaikan dari latihan">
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
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-black text-white">Memuat Profil Pemain…</h1>
        <p className="mt-3 text-zinc-300">
          Data pemain sedang dimuat dari database musim 2026/27.
        </p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-black text-white">Profil Gagal Dimuat</h1>
        <p className="mt-3 text-zinc-300">{loadError}</p>
        <div className="mt-6">
          <Link
            href="/players"
            className="rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
          >
            Kembali ke Database Pemain
          </Link>
        </div>
      </main>
    );
  }

  if (!player) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-black text-white">Pemain Tidak Ditemukan</h1>
        <p className="mt-3 text-zinc-300">
          Tidak ada pemain dengan ID{" "}
          <code className="rounded bg-night-700 px-2 py-0.5 text-sm text-pitch-300">
            {id || "(kosong)"}
          </code>{" "}
          di database COACHLINE.
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Kemungkinan penyebabnya: tautan sudah kedaluwarsa, ID salah ketik,
          atau pemain tersebut belum masuk dalam 13 liga terverifikasi musim
          2026/27. Database ini hanya berisi pemain yang sudah diriset dan
          terverifikasi — pemain yang belum terverifikasi tidak ditampilkan.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/players"
            className="rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
          >
            Kembali ke Database Pemain
          </Link>
          <Link
            href="/squad"
            className="rounded-lg border border-night-600 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-night-700"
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
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link href="/players" className="text-sm font-semibold text-pitch-400 hover:text-pitch-300">
        ← Kembali ke Database Pemain
      </Link>

      {/* Identitas */}
      <section className="mt-4 rounded-xl border border-night-600 bg-night-800 p-5">
        <div className="flex flex-wrap items-start gap-5">
          <PlayerAvatar name={player.name} position={player.position} size={96} showNote />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-black text-white">{player.name}</h1>
              {simulated && (
                <span className="rounded-md bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-400">
                  SIMULASI — data belum terverifikasi
                </span>
              )}
              {isStarter && (
                <span className="rounded-md bg-pitch-500/15 px-2 py-1 text-xs font-bold text-pitch-300">
                  Starter di skuad saya
                </span>
              )}
              {isBench && (
                <span className="rounded-md bg-sky-500/15 px-2 py-1 text-xs font-bold text-sky-300">
                  Cadangan di skuad saya
                </span>
              )}
            </div>
            <p className="mt-1 text-zinc-300">
              {player.detail} · {POSITION_LABELS[player.position]}
              {player.number !== null ? ` · Nomor punggung ${player.number}` : " · Nomor punggung tidak tercatat"}
            </p>
            <p className="text-zinc-400">
              {club?.name ?? "Tanpa klub"}
              {league ? ` · ${league.name} (${league.country}, ${league.season})` : ""}
            </p>
            <div className="mt-3 grid max-w-xl grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded-lg bg-night-700 px-3 py-2">
                <p className="text-xs text-zinc-400">Umur</p>
                <p className="font-bold text-white">{formatAge(player.age)}</p>
              </div>
              <div className="rounded-lg bg-night-700 px-3 py-2">
                <p className="text-xs text-zinc-400">Kewarganegaraan</p>
                <p className="font-bold text-white">{player.nationality || "Tidak tersedia"}</p>
              </div>
              <div className="rounded-lg bg-night-700 px-3 py-2">
                <p className="text-xs text-zinc-400">Tanggal lahir</p>
                <p className="font-bold text-white">{player.dob ? formatDateId(player.dob) : "Tidak tersedia"}</p>
              </div>
              <div className="rounded-lg bg-night-700 px-3 py-2">
                <p className="text-xs text-zinc-400">Klub</p>
                <p className="font-bold text-white">{club?.name ?? "—"}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-zinc-500">
              Tinggi, berat badan, dan kaki dominan belum tersedia di data
              riset musim 2026/27 — tidak ditampilkan agar tidak dikarang.
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-pitch-600 bg-night-700 px-5 py-4 text-center">
            <p className="text-xs font-semibold text-zinc-400">Overall</p>
            <p className="text-5xl font-black tabular-nums text-pitch-400">{player.overall}</p>
            <p className="mt-1 text-xs text-zinc-400">Potensi {player.potential}</p>
            <p className="mt-1 text-[11px] text-zinc-500">Estimasi game, bukan data resmi</p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {/* Atribut */}
        <section className="rounded-xl border border-night-600 bg-night-800 p-5 lg:col-span-2">
          <h2 className="text-lg font-bold text-white">Atribut Pemain</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Semua atribut 1–99 adalah <strong className="text-zinc-200">estimasi game</strong>, bukan data
            resmi. Nilai dengan tanda + adalah kenaikan dari latihan di karier
            Anda (atribut efektif = dasar + kenaikan).
          </p>
          {ATTRIBUTE_GROUPS.filter(
            (g) => player.position === "GK" || g.title !== "Kiper",
          ).map((group) => (
            <div key={group.title} className="mt-5">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-pitch-400">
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
          <section className="rounded-xl border border-night-600 bg-night-800 p-5">
            <h2 className="text-lg font-bold text-white">Info Karier</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Nilai di bawah ini adalah nilai game (estimasi), bukan data resmi.
            </p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Nilai pasar</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.marketValue)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Gaji (per tahun)</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.salary)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Overall</dt><dd className="font-bold tabular-nums text-white">{player.overall} (estimasi game)</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Potensi</dt><dd className="font-bold tabular-nums text-white">{player.potential} (estimasi game)</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Durasi kontrak</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-zinc-400">Status transfer</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
            </dl>
            <p className="mt-3 text-xs text-zinc-500">
              Statistik musim, riwayat transfer, dan riwayat cedera belum
              tersedia untuk musim 2026/27 — akan ditampilkan setelah ada
              sumber terverifikasi atau provider yang terkonfigurasi.
            </p>
          </section>

          {/* Kondisi */}
          <section className="rounded-xl border border-night-600 bg-night-800 p-5">
            <h2 className="text-lg font-bold text-white">Kondisi Saat Ini</h2>
            {dev ? (
              <p className="mt-0.5 text-xs text-zinc-400">
                Kondisi di karier Anda (berubah lewat latihan dan pertandingan).
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-zinc-400">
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
                    <span className="text-zinc-300">{label}</span>
                    <span className="font-bold tabular-nums text-white">{value}/100</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-night-600">
                    <div
                      className={`h-full rounded-full ${value >= 70 ? "bg-pitch-500" : value >= 45 ? "bg-amber-400" : "bg-red-400"}`}
                      style={{ width: `${value}%` }}
                    />
                  </div>
                </div>
              ))}
              {dev?.fatigue !== undefined && (
                <p className="pt-1 text-sm text-zinc-300">Kelelahan: <strong className="text-white">{dev.fatigue}/100</strong></p>
              )}
              {dev?.injuryWeeksLeft !== undefined && dev.injuryWeeksLeft > 0 && (
                <p className="text-sm font-semibold text-red-400">
                  Cedera — absen {dev.injuryWeeksLeft} minggu lagi.
                </p>
              )}
              {(!dev?.injuryWeeksLeft || dev.injuryWeeksLeft === 0) && (
                <p className="pt-1 text-sm text-pitch-300">Fit — tidak ada cedera tercatat.</p>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Rekomendasi pengembangan */}
      <section className="mt-5 rounded-xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-bold text-white">Rekomendasi Pengembangan</h2>
        <p className="mt-0.5 text-sm text-zinc-400">
          Drill yang disarankan berdasarkan posisi ({player.detail}) dan
          atribut terlemah pemain. Latihan ini tersedia di menu Latihan dan
          berdampak nyata pada atribut, kebugaran, dan ketajaman.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {drills.map((d, i) => (
            <article key={d.id} className="rounded-xl border border-night-600 bg-night-700 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-pitch-400">
                Prioritas {i + 1} · {d.focus}
              </p>
              <h3 className="mt-1 font-bold text-white">{d.name}</h3>
              <p className="mt-1 text-sm text-zinc-300">{d.description}</p>
              <p className="mt-2 text-xs text-zinc-400">
                Melatih: {d.attributes.map((k) => ATTRIBUTE_LABELS[k]).join(", ")}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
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
            className="inline-block rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
          >
            Buka Jadwal Latihan
          </Link>
        </div>
      </section>

      {/* Provenance */}
      <section className="mt-5 rounded-xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-bold text-white">Sumber Data</h2>
        <p className="mt-2 text-sm text-zinc-300">{player.provenance.source}</p>
        <p className="mt-1 text-sm text-zinc-400">
          Terverifikasi: <strong className="text-zinc-200">{formatDateId(player.provenance.asOf)}</strong>
          {player.provenance.sourceUrl && (
            <>
              {" · "}
              <a
                href={player.provenance.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-pitch-400 underline hover:text-pitch-300"
              >
                Buka sumber
              </a>
            </>
          )}
        </p>
        {club && (
          <p className="mt-1 text-sm text-zinc-400">
            Klub: {club.name} — sumber: {club.provenance.source} · diverifikasi{" "}
            {formatDateId(club.provenance.asOf)}
          </p>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          Fakta pemain (nama, posisi, klub, nomor, kewarganegaraan, tanggal
          lahir) berasal dari riset manual musim 2026/27. Rating, atribut,
          nilai pasar, dan gaji adalah estimasi game yang dihitung dari
          liga dan umur pemain, bukan data resmi.
        </p>
      </section>
    </main>
  );
}
