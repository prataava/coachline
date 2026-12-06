// COACHLINE — Profil Detail Pemain (Wave B2-E, FM VIDEO REBUILD).
// Bentuk FM (V10 Haaland 11:01): kiri foto + nama/posisi/umur/kebangsaan +
// mini-pitch + tab In/Out of Possession + daftar peran berbintang; tengah
// atribut Technical/Mental/Physical angka hijau; kanan panel Info.
// Sub-layar via tab: Profil / Atribut / Latihan / Fisio / Info Karier /
// Riwayat — yang belum ada datanya dilabeli jujur, bukan dikarang.
// Semua rating/atribut = ESTIMATED RATING (estimasi game), bukan data resmi.
"use client";
import "@/components/game/b2/b2.css";

import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getClub, getLeagues, getPlayerById } from "@/lib/data/loader";
import { loadCareer } from "@/lib/store/career-store";
import { loadActiveGameCareer } from "@/lib/game/career-store";
import { gameCareerToLegacyCareer } from "@/lib/game/game-career-legacy";
import { loadTrainingState } from "@/lib/game/training-store";
import type { Club, League, Player, PlayerAttributes, PlayerDevelopmentState, PositionCode } from "@/lib/data/types";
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
import { GameTabs, StatBar } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import { clubPalette } from "@/components/game/identity/club-palette";
import { nationalityCode } from "@/components/game/identity/nationality";
import { deriveForm, playerStatus } from "@/lib/game/squad-pick";
import { joinWithSeparator } from "@/lib/game/format";

/** Kapten yang ditunjuk — key sama dengan Skuad (Batch 7). */
const CAPTAIN_KEY = "coachline:captain";

interface AppointedCaptain {
  clubId: string;
  playerId: string;
  playerName: string;
  appointedAt: string;
}

function loadAppointedCaptain(): AppointedCaptain | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CAPTAIN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as AppointedCaptain).clubId === "string" &&
      typeof (parsed as AppointedCaptain).playerId === "string"
    ) {
      return parsed as AppointedCaptain;
    }
    return null;
  } catch {
    return null;
  }
}

/** Satukan perkembangan dari dua sistem latihan (Batch 7) — cermin
 * mergePlayerDev di Skuad: gain dijumlahkan, kondisi memakai sistem
 * game bila ada, cedera memakai yang terlama. */
function mergePlayerDev(
  legacyDev: PlayerDevelopmentState | undefined,
  gameDev: PlayerDevelopmentState | undefined,
): PlayerDevelopmentState | undefined {
  if (!legacyDev) return gameDev;
  if (!gameDev) return legacyDev;
  const attributeGains = { ...(legacyDev.attributeGains ?? {}) };
  for (const [key, gain] of Object.entries(gameDev.attributeGains ?? {})) {
    const attr = key as keyof typeof attributeGains;
    attributeGains[attr] =
      Math.round(((attributeGains[attr] ?? 0) + (gain ?? 0)) * 100) / 100;
  }
  return {
    fitness: gameDev.fitness,
    morale: gameDev.morale,
    sharpness: gameDev.sharpness,
    fatigue: gameDev.fatigue ?? legacyDev.fatigue,
    injuryWeeksLeft: Math.max(
      legacyDev.injuryWeeksLeft ?? 0,
      gameDev.injuryWeeksLeft ?? 0,
    ),
    attributeGains,
  };
}

function AttributeRow({ label, value, gain }: { label: string; value: number; gain?: number }) {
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
      <span className="b2-attr-num w-8 shrink-0 text-right text-sm" data-low={value < 60}>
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

interface RoleDef {
  name: string;
  keys: (keyof PlayerAttributes)[];
}

const ROLES_BY_POSITION: Record<PositionCode, RoleDef[]> = {
  GK: [
    { name: "Kiper (Shot Stopper)", keys: ["reflexes", "handling", "diving"] },
    { name: "Sweeper Keeper", keys: ["reflexes", "distribution", "pace", "decisions"] },
    { name: "Kiper Distribusi", keys: ["distribution", "passing", "composure"] },
  ],
  DF: [
    { name: "Bek Tengah", keys: ["tackling", "heading", "strength", "marking"] },
    { name: "Bek Sayap", keys: ["pace", "crossing", "tackling", "stamina"] },
    { name: "Wing-Back", keys: ["pace", "crossing", "stamina", "workRate"] },
    { name: "Bek Pengumpan", keys: ["passing", "ballControl", "tackling", "vision"] },
  ],
  MF: [
    { name: "Gelandang Bertahan", keys: ["tackling", "positioning", "stamina", "strength"] },
    { name: "Deep-Lying Playmaker", keys: ["passing", "vision", "decisions", "composure"] },
    { name: "Box-to-Box", keys: ["stamina", "workRate", "tackling", "passing"] },
    { name: "Gelandang Serang", keys: ["vision", "passing", "dribbling", "finishing"] },
  ],
  FW: [
    { name: "Poacher", keys: ["finishing", "firstTouch", "composure", "positioning"] },
    { name: "Target Forward", keys: ["heading", "strength", "jumping", "finishing"] },
    { name: "Winger", keys: ["pace", "dribbling", "crossing", "acceleration"] },
    { name: "Inside Forward", keys: ["finishing", "dribbling", "pace", "composure"] },
    { name: "Complete Forward", keys: ["finishing", "heading", "pace", "passing"] },
  ],
};

function roleStars(attrs: PlayerAttributes, keys: (keyof PlayerAttributes)[]): number {
  let sum = 0;
  let n = 0;
  for (const k of keys) {
    const v = attrs[k];
    if (typeof v === "number") {
      sum += v;
      n += 1;
    }
  }
  const avg = n > 0 ? sum / n : 50;
  if (avg >= 80) return 5;
  if (avg >= 72) return 4;
  if (avg >= 65) return 3;
  if (avg >= 55) return 2;
  return 1;
}

/** Posisi dot di mini-pitch dari detail posisi (x: 8–92, y: 8–92; y besar = menyerang). */
function pitchSpot(detail: string, position: PositionCode, inPossession: boolean): { x: number; y: number; label: string } {
  const d = detail.trim().toUpperCase();
  const y = inPossession ? 1 : 0;
  if (position === "GK") return { x: 50, y: 10, label: "Kiper" };
  if (d === "CB" || d === "LCB" || d === "RCB") return { x: 50, y: 26 + y * 8, label: "Bek Tengah" };
  if (d === "LB" || d === "LWB") return { x: 20, y: 34 + y * 12, label: "Bek Kiri" };
  if (d === "RB" || d === "RWB") return { x: 80, y: 34 + y * 12, label: "Bek Kanan" };
  if (d === "DM" || d === "CDM") return { x: 50, y: 42 + y * 10, label: "Gelandang Bertahan" };
  if (d === "CM" || d === "LCM" || d === "RCM") return { x: 50, y: 54 + y * 10, label: "Gelandang Tengah" };
  if (d === "CAM" || d === "AM") return { x: 50, y: 66 + y * 8, label: "Gelandang Serang" };
  if (d === "LW" || d === "LM") return { x: 20, y: 68 + y * 12, label: "Sayap Kiri" };
  if (d === "RW" || d === "RM") return { x: 80, y: 68 + y * 12, label: "Sayap Kanan" };
  if (d === "ST" || d === "CF") return { x: 50, y: 84 + y * 6, label: "Striker" };
  if (position === "DF") return { x: 50, y: 30 + y * 8, label: "Bek" };
  if (position === "MF") return { x: 50, y: 54 + y * 10, label: "Gelandang" };
  return { x: 50, y: 82 + y * 6, label: "Penyerang" };
}

const SUB_TABS = [
  { id: "profile", label: "Profil" },
  { id: "attributes", label: "Atribut" },
  { id: "training", label: "Latihan" },
  { id: "physio", label: "Fisio" },
  { id: "info", label: "Info Karier" },
  { id: "history", label: "Riwayat" },
];

function PlayerDetailPageInner() {
  const params = useParams();
  const id = typeof params.id === "string" ? decodeURIComponent(params.id) : "";

  const [player, setPlayer] = useState<Player | null>(null);
  const [club, setClub] = useState<Club | undefined>(undefined);
  const [league, setLeague] = useState<League | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState("profile");
  const [possession, setPossession] = useState("in");
  // Dukungan shell (cermin kontrak B2 di match/[id]): bila profil dibuka
  // dari shell (?shell=1), tautan kembali mempertahankan ?shell=1 supaya
  // tidak keluar dari shell (Nav website muncul lagi). Dibaca dari
  // window.location supaya tidak butuh Suspense boundary saat prerender.
  const [inShell, setInShell] = useState(false);
  useEffect(() => {
    setInShell(new URLSearchParams(window.location.search).get("shell") === "1");
  }, []);
  const shellSuffix = inShell ? "?shell=1" : "";
  // Batch 7: profil game-first — karier game aktif dulu (via konversi
  // game→legacy), fallback karier klasik. Dulu hanya loadCareer() sehingga
  // karier game-only tidak dikenali (badge Starter/Reserve + data latihan
  // tidak muncul).
  const { career, legacy } = useMemo(() => {
    let game = null;
    let legacyCareer = null;
    try {
      game = loadActiveGameCareer();
    } catch {
      game = null;
    }
    try {
      legacyCareer = loadCareer();
    } catch {
      legacyCareer = null;
    }
    return {
      career: gameCareerToLegacyCareer(game) ?? legacyCareer,
      legacy: legacyCareer,
    };
  }, []);
  const [captain, setCaptain] = useState<AppointedCaptain | null>(null);

  useEffect(() => {
    setCaptain(loadAppointedCaptain());
  }, []);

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
      <main className="cl-legacy-page b2-wrap">
        <p className="b2-eyebrow">Profil Pemain</p>
        <h1 className="b2-title mt-2">Memuat Profil Pemain…</h1>
        <p className="b2-sub">Data pemain sedang dimuat dari database musim 2026/27.</p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="cl-legacy-page b2-wrap">
        <p className="b2-eyebrow">Profil Pemain</p>
        <h1 className="b2-title mt-2">Profil Gagal Dimuat</h1>
        <p className="b2-sub">{loadError}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {inShell && (
            <Link href="/game/career/hub?shell=1" className="cl-btn-primary">
              ← Kembali ke Karier
            </Link>
          )}
          <Link href={`/players${shellSuffix}`} className="cl-btn-primary">
            Kembali ke Database Pemain
          </Link>
        </div>
      </main>
    );
  }

  if (!player) {
    return (
      <main className="cl-legacy-page b2-wrap">
        <p className="b2-eyebrow">Profil Pemain</p>
        <h1 className="b2-title mt-2">Pemain Tidak Ditemukan</h1>
        <p className="b2-sub">
          Tidak ada pemain dengan ID{" "}
          <code className="rounded bg-[var(--cl-surface-2)] px-2 py-0.5 text-sm text-[var(--cl-pitch-bright)]">
            {id || "(kosong)"}
          </code>{" "}
          di database COACHLINE.
        </p>
        <p className="mt-2 text-sm text-[var(--cl-text-2)]">
          Kemungkinan penyebabnya: tautan sudah kedaluwarsa, ID salah ketik, atau pemain tersebut belum masuk dalam 13 liga terverifikasi musim 2026/27. Database ini hanya berisi pemain yang sudah diriset dan terverifikasi — pemain yang belum terverifikasi tidak ditampilkan.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {inShell && (
            <Link href="/game/career/hub?shell=1" className="cl-btn-primary">
              ← Kembali ke Karier
            </Link>
          )}
          <Link href={`/players${shellSuffix}`} className="cl-btn-primary">
            Kembali ke Database Pemain
          </Link>
          <Link href={`/squad${shellSuffix}`} className="cl-btn-ghost">
            Lihat Skuad Saya
          </Link>
        </div>
      </main>
    );
  }

  // Batch 7: data latihan dari DUA sistem — legacy playerDevelopment
  // (/training) + game training states (TrainingScreen /game/training).
  // Dev legacy hanya dipakai bila karier klasiknya seklub dengan pemain.
  const legacyDev =
    legacy?.contract.clubId === player.clubId
      ? legacy.playerDevelopment?.[player.id]
      : undefined;
  let gameDev: PlayerDevelopmentState | undefined;
  try {
    gameDev = loadTrainingState(player.clubId ?? "")?.dev[player.id];
  } catch {
    gameDev = undefined;
  }
  const dev = mergePlayerDev(legacyDev, gameDev);
  const attrs = effectiveAttributes(player, dev);
  const condition = effectiveCondition(player, dev);
  const drills = recommendedDrills(player, dev);
  const inMySquad = career?.contract.clubId === player.clubId;
  const isStarter = inMySquad && Object.values(career?.lineup ?? {}).includes(player.id);
  const isBench = inMySquad && (career?.bench ?? []).includes(player.id);
  const isCaptain =
    inMySquad &&
    captain?.clubId === player.clubId &&
    captain.playerId === player.id;

  function toggleCaptain() {
    if (!inMySquad || !player || typeof window === "undefined") return;
    if (isCaptain) {
      try {
        localStorage.removeItem(CAPTAIN_KEY);
      } catch {
        // Abaikan — state tetap dihapus di layar.
      }
      setCaptain(null);
      return;
    }
    const next: AppointedCaptain = {
      clubId: player.clubId ?? "",
      playerId: player.id,
      playerName: player.name,
      appointedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(CAPTAIN_KEY, JSON.stringify(next));
    } catch {
      // Penyimpanan gagal — jangan klaim sukses; state tidak diubah.
      return;
    }
    setCaptain(next);
  }
  const gains = dev?.attributeGains ?? {};
  const simulated = player.provenance.isSimulated;
  const form = deriveForm(player, dev);
  const status = playerStatus(player, dev);
  const flag = nationalityCode(player.nationality);
  const crest = club ? clubPalette(club.name) : null;
  const roles = ROLES_BY_POSITION[player.position]
    .map((r) => ({ ...r, stars: roleStars(attrs, r.keys) }))
    .sort((a, b) => b.stars - a.stars);
  const bestRole = roles[0];
  const spot = pitchSpot(player.detail, player.position, possession === "in");
  const fatigue = dev?.fatigue ?? Math.max(0, 100 - player.fitness);

  return (
    <main className="cl-legacy-page b2-wrap">
      <div className="flex flex-wrap items-center gap-3">
        {inShell && (
          <Link href="/game/career/hub?shell=1" className="cl-btn-primary">
            ← Kembali ke Karier
          </Link>
        )}
        <Link href={`/players${shellSuffix}`} className="text-sm font-semibold text-[var(--cl-pitch-bright)] hover:text-[var(--cl-pitch-bright)]">
          ← Kembali ke Database Pemain
        </Link>
      </div>

      <p className="b2-eyebrow mt-4">Profil Pemain · Musim 2026/27 · Estimated Rating</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h1 className="b2-title">{player.name}</h1>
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
        {isCaptain && (
          <span className="rounded-md bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-300">
            Kapten
          </span>
        )}
        {status && (
          <span className="b2-status" data-tone={status.tone} title={status.label}>
            {status.code} — {status.label}
          </span>
        )}
      </div>
      {simulated && (
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-amber-300">
          {player.name === player.id
            ? "Profil placeholder — ID ini tidak ditemukan di database musim 2026/27; OVR 60 adalah nilai awal game, bukan rating resmi."
            : "Data pemain ini belum terverifikasi — rating dan atribut adalah estimasi game (SIMULASI), bukan data resmi."}
        </p>
      )}
      {inMySquad && (
        <div className="mt-3">
          <button
            type="button"
            onClick={toggleCaptain}
            className="rounded-lg border border-amber-400/50 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/10"
          >
            {isCaptain ? "Lepas Jabatan Kapten" : "Tunjuk sebagai Kapten"}
          </button>
        </div>
      )}
      <p className="b2-sub">
        {joinWithSeparator(
          " · ",
          player.detail,
          POSITION_LABELS[player.position],
          player.number !== null ? `Nomor punggung ${player.number}` : "Nomor punggung tidak tercatat",
          club?.name ?? "Tanpa klub",
          league ? `${league.name} (${league.country}, ${league.season})` : "",
        )}
      </p>

      <div className="mt-4">
        <GameTabs tabs={SUB_TABS} active={tab} onChange={setTab} testId="player-profile" />
      </div>

      {/* ===== Tab Profil: bentuk FM 3 kolom ===== */}
      {tab === "profile" && (
        <div className="b2-profile mt-4">
          {/* Kiri: potret + info + mini-pitch + peran */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:col-start-1">
            <section className="b2-card">
              <div className="flex items-start gap-4">
                <PlayerAvatar name={player.name} position={player.position} size={96} showNote playerId={player.id} number={player.number ?? undefined} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {flag && <FlagChip code={flag} name={player.nationality} size={26} />}
                    <span className="font-bold text-white">{player.nationality || "Kewarganegaraan tidak tersedia"}</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                    {joinWithSeparator(" · ", POSITION_LABELS[player.position], formatAge(player.age), player.dob ? formatDateId(player.dob) : "Tanggal lahir tidak tersedia")}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    {club && crest && (
                      <ClubCrest name={club.name} primary={crest.primary} secondary={crest.secondary} shape={crest.shape} pattern={crest.pattern} size={28} />
                    )}
                    <span className="text-sm font-bold text-white">{club?.name ?? "Tanpa klub"}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="text-center">
                      <span className="block text-[11px] text-[var(--cl-text-2)]">OVR</span>
                      <span className="b2-ovr text-lg" data-tier={player.overall >= 75 ? "top" : player.overall >= 65 ? "mid" : "low"}>{player.overall}</span>
                    </span>
                    <span className="text-center">
                      <span className="block text-[11px] text-[var(--cl-text-2)]">Potensi</span>
                      <span className="text-lg font-black text-white">{player.potential}</span>
                    </span>
                    <span className="text-center">
                      <span className="block text-[11px] text-[var(--cl-text-2)]">Forma</span>
                      <span className="text-lg font-black text-white">{form}</span>
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-[var(--cl-text-3)]">
                    Overall, potensi, dan forma adalah estimasi game, bukan data resmi.
                  </p>
                </div>
              </div>
            </section>

            <section className="b2-card">
              <h2>Posisi di Lapangan</h2>
              <GameTabs
                tabs={[
                  { id: "in", label: "In Possession" },
                  { id: "out", label: "Out of Possession" },
                ]}
                active={possession}
                onChange={setPossession}
                testId="player-possession"
              />
              <div className="b2-minipitch relative mt-3">
                <div className="pointer-events-none absolute inset-2 rounded border border-white/60" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60" />
                <div
                  className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-pink-600 text-[11px] font-black text-white shadow-lg"
                  style={{ left: `${spot.x}%`, top: `${100 - spot.y}%` }}
                  title={spot.label}
                >
                  {player.detail.slice(0, 2)}
                </div>
              </div>
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                {possession === "in"
                  ? `Saat menguasai bola: ${spot.label} — naik membantu serangan dari ${player.detail}.`
                  : `Saat kehilangan bola: ${spot.label} — turun menjaga bentuk pertahanan dari ${player.detail}.`}
              </p>
              <p className="mt-1 text-[11px] text-[var(--cl-text-3)]">
                Posisi di lapangan diturunkan dari detail posisi database (estimasi game).
              </p>
            </section>

            <section className="b2-card">
              <h2>Peran</h2>
              <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
                Kecocokan peran dihitung dari atribut pemain (estimasi game) — bintang bukan penilaian resmi.
              </p>
              <ul className="mt-3 space-y-2">
                {roles.map((r) => (
                  <li key={r.name} className="b2-role">
                    <span className={r.name === bestRole.name ? "font-bold text-white" : ""}>
                      {r.name}
                      {r.name === bestRole.name && " ★"}
                    </span>
                    <span className="b2-stars" aria-label={`${r.stars} dari 5 bintang`}>
                      {"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Tengah: atribut utama */}
          <section className="b2-card lg:col-start-2">
            <h2>Atribut Pemain</h2>
            <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
              Semua atribut 1–99 adalah <strong className="text-[var(--cl-text)]">estimasi game</strong>, bukan data resmi. Nilai dengan tanda + adalah kenaikan dari latihan di karier Anda.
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
                      <AttributeRow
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

          {/* Kanan: panel Info */}
          <div className="space-y-4 lg:col-start-3">
            <section className="b2-card">
              <h2>Info</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Klub</dt><dd className="font-bold text-white">{club?.name ?? "—"}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Liga</dt><dd className="font-bold text-white">{league?.name ?? "—"}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Kewarganegaraan</dt><dd className="font-bold text-white">{player.nationality || "Tidak tersedia"}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Umur</dt><dd className="font-bold text-white">{formatAge(player.age)}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Tanggal lahir</dt><dd className="font-bold text-white">{player.dob ? formatDateId(player.dob) : "Tidak tersedia"}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Peran terbaik</dt><dd className="font-bold text-white">{bestRole.name}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-[var(--cl-text-3)]">
                Tinggi, berat badan, kaki dominan, dan kepribadian belum tersedia di data riset musim 2026/27 — tidak ditampilkan agar tidak dikarang.
              </p>
            </section>

            <section className="b2-card">
              <h2>Kondisi Saat Ini</h2>
              {dev ? (
                <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">Kondisi di karier Anda (berubah lewat latihan dan pertandingan).</p>
              ) : (
                <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">Kondisi awal game. Setelah pemain masuk karier Anda, kondisi berubah lewat latihan dan pertandingan.</p>
              )}
              <div className="mt-3 space-y-3">
                <StatBar label="Kebugaran" value={condition.fitness} display={`${condition.fitness}/100`} />
                <StatBar label="Moral" value={condition.morale} display={`${condition.morale}/100`} />
                <StatBar label="Ketajaman" value={condition.sharpness} display={`${condition.sharpness}/100`} />
                <StatBar label="Kelelahan" value={fatigue} display={`${fatigue}/100`} />
              </div>
              {status ? (
                <p className="pt-2 text-sm font-semibold text-red-400">{status.label}.</p>
              ) : (
                <p className="pt-2 text-sm text-[var(--cl-pitch-bright)]">Fit — tidak ada cedera tercatat.</p>
              )}
            </section>

            <section className="b2-card">
              <h2>Nilai Game</h2>
              <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">Nilai di bawah ini adalah nilai game (estimasi), bukan data resmi.</p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Nilai pasar</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.marketValue)}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Gaji (per tahun)</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.salary)}</dd></div>
                <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Durasi kontrak</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
              </dl>
            </section>
          </div>
        </div>
      )}

      {/* ===== Tab Atribut: semua grup ===== */}
      {tab === "attributes" && (
        <section className="b2-card mt-4">
          <h2>Atribut Lengkap — {player.name}</h2>
          <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">
            Semua atribut 1–99 adalah <strong className="text-[var(--cl-text)]">estimasi game</strong>, bukan data resmi. Nilai dengan tanda + adalah kenaikan dari latihan di karier Anda.
          </p>
          <div className="mt-4 grid gap-6 lg:grid-cols-3">
            {ATTRIBUTE_GROUPS.filter(
              (g) => player.position === "GK" || g.title !== "Kiper",
            ).map((group) => (
              <div key={group.title}>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--cl-pitch-bright)]">
                  {group.title}
                </h3>
                <div className="space-y-2">
                  {group.keys
                    .filter((k) => typeof attrs[k] === "number")
                    .map((k) => (
                      <AttributeRow
                        key={k}
                        label={ATTRIBUTE_LABELS[k]}
                        value={attrs[k] as number}
                        gain={gains[k]}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===== Tab Latihan: training report ===== */}
      {tab === "training" && (
        <section className="b2-card mt-4">
          <h2>Laporan Latihan — {player.name}</h2>
          <p className="mt-0.5 text-sm text-[var(--cl-text-2)]">
            Fokus peran terbaik saat ini: <strong className="text-white">{bestRole.name}</strong> ({bestRole.stars}/5 bintang, estimasi game).
            {dev
              ? " Perkembangan di bawah ini tercatat dari latihan di karier Anda."
              : " Belum ada sesi latihan tercatat untuk pemain ini di karier Anda — jalankan latihan untuk melihat perkembangan."}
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
          <p className="mt-4 text-sm text-[var(--cl-text-2)]">
            Intensitas dan gerakan pilihan (preferred move) belum tercatat untuk pemain ini — akan tampil di sini setelah ada sesi latihan individual yang tersimpan.
          </p>
          <div className="mt-4">
            <Link href="/game/training" className="cl-btn-primary">
              Buka Jadwal Latihan
            </Link>
          </div>
        </section>
      )}

      {/* ===== Tab Fisio: physio report 4 seksi ===== */}
      {tab === "physio" && (
        <section className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="b2-card">
            <h2>1 · Kondisi Saat Ini</h2>
            <div className="mt-3 space-y-3">
              <StatBar label="Kebugaran" value={condition.fitness} display={`${condition.fitness}/100`} />
              <StatBar label="Moral" value={condition.morale} display={`${condition.morale}/100`} />
              <StatBar label="Ketajaman" value={condition.sharpness} display={`${condition.sharpness}/100`} />
            </div>
          </div>
          <div className="b2-card">
            <h2>2 · Kelelahan &amp; Beban</h2>
            <div className="mt-3 space-y-3">
              <StatBar label="Kelelahan" value={fatigue} display={`${fatigue}/100`} />
            </div>
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">
              {fatigue > 75
                ? "Kelelahan tinggi — pertimbangkan sesi recovery atau istirahat di jadwal latihan."
                : fatigue > 50
                  ? "Kelelahan sedang — pantau lewat jadwal latihan mingguan."
                  : "Kelelahan rendah — siap berlatih dan bermain."}
            </p>
          </div>
          <div className="b2-card">
            <h2>3 · Cedera Saat Ini</h2>
            {status ? (
              <p className="mt-2 text-sm font-semibold text-red-400">{status.label}.</p>
            ) : (
              <p className="mt-2 text-sm text-[var(--cl-pitch-bright)]">Fit — tidak ada cedera tercatat.</p>
            )}
            <p className="mt-2 text-xs text-[var(--cl-text-3)]">
              Jenis dan durasi cedera adalah mekanik game dari training engine, bukan diagnosis medis.
            </p>
          </div>
          <div className="b2-card">
            <h2>4 · Riwayat Cedera</h2>
            <p className="mt-2 text-sm text-[var(--cl-text-2)]">
              Belum ada riwayat cedera tercatat untuk pemain ini di karier Anda — riwayat akan muncul setelah pemain mengalami cedera dan pulih selama karier berjalan.
            </p>
          </div>
        </section>
      )}

      {/* ===== Tab Info Karier ===== */}
      {tab === "info" && (
        <section className="b2-card mt-4">
          <h2>Info Karier — {player.name}</h2>
          <p className="mt-0.5 text-xs text-[var(--cl-text-2)]">Nilai di bawah ini adalah nilai game (estimasi), bukan data resmi.</p>
          <dl className="mt-3 max-w-xl space-y-2 text-sm">
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Nilai pasar</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.marketValue)}</dd></div>
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Gaji (per tahun)</dt><dd className="font-bold tabular-nums text-white">{formatEuro(player.salary)}</dd></div>
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">OVR</dt><dd className="font-bold tabular-nums text-white">{player.overall} (estimasi game)</dd></div>
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Potensi</dt><dd className="font-bold tabular-nums text-white">{player.potential} (estimasi game)</dd></div>
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Durasi kontrak</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
            <div className="b2-kv"><dt className="text-[var(--cl-text-2)]">Status transfer</dt><dd className="font-bold text-white">Tidak tersedia di data riset</dd></div>
          </dl>
          <p className="mt-3 text-xs text-[var(--cl-text-3)]">
            Statistik musim, riwayat transfer, dan riwayat cedera belum tersedia untuk musim 2026/27 — akan ditampilkan setelah ada sumber terverifikasi atau provider yang terkonfigurasi.
          </p>
        </section>
      )}

      {/* ===== Tab Riwayat: belum ada data ===== */}
      {tab === "history" && (
        <section className="b2-card mt-4">
          <h2>Riwayat — {player.name}</h2>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Belum tersedia — belum ada data pertandingan, statistik musim, atau riwayat transfer pemain ini di database musim 2026/27. Riwayat akan tampil setelah data pertandingan karier tercatat atau sumber terverifikasi tersedia. Tidak ada riwayat yang dikarang.
          </p>
        </section>
      )}

      {/* Provenance */}
      <section className="b2-card mt-5">
        <h2>Sumber Data</h2>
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
          Fakta pemain (nama, posisi, klub, nomor, kewarganegaraan, tanggal lahir) berasal dari riset manual musim 2026/27. Rating, atribut, nilai pasar, dan gaji adalah estimasi game yang dihitung dari liga dan umur pemain, bukan data resmi.
        </p>
      </section>
    </main>
  );
}

// Dukungan shell minimal (cermin pola /squad dan /players): halaman
// profil dibungkus GameLegacyWrapper supaya, bila dibuka dari shell
// (?shell=1), tampil bar "Back to Title" yang sama seperti rute legacy
// lain — bukan halaman telanjang tanpa jalan kembali ke shell.
export default function PlayerDetailPage() {
  return (
    <GameLegacyWrapper title="Profil Pemain">
      <PlayerDetailPageInner />
    </GameLegacyWrapper>
  );
}
