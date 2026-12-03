// COACHLINE Wave B2-B — Recruitment Hub (Transfers + Scouting, layar 9).
// FM26 Recruitment Hub: rekomendasi, Recruitment Focuses, Agent Offers,
// anggaran, scouting coverage, shortlist. Negosiasi gaya SMS (V10: chat
// vertikal agen + detail tawaran) dengan mood gauge (GameGauge) + Finalise Deal.
// DATA NYATA: semua pemain dari database 2026/27 (7.977 pemain / 250 klub)
// via loadPlayersIndex; marketValue + salary adalah ESTIMASI GAME dari
// database — BUKAN harga transfer resmi. Negosiasi + tawaran agen adalah
// SIMULASI mesin game. Transfer yang difinalisasi memotong anggaran karier
// dan tercatat di log + inbox (lihat finaliseTransfer di career-store);
// skuad laga memakai database klub statis — pemain rekrutan tampil di
// daftar "Direkrut musim ini" + Skuad (tag "Direkrut"), bukan di database.
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getClubs, loadPlayersIndex } from "@/lib/data/loader";
import type { Club, Player, PlayerSummary } from "@/lib/data/types";
import type {
  CareerGame,
  CareerNegotiation,
  CareerRecruitment,
  CompletedTransfer,
  NegotiationChatMessage,
} from "@/lib/game/career-store";
import { GameGauge, GameSelect } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip, PlayerSilhouette } from "@/components/game/identity";
import { countryCodeFor, crestColorsForClub } from "@/components/game/career/club-visual";

function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

function formatEurShort(value: number): string {
  if (value >= 1_000_000) return `€${(value / 1_000_000).toFixed(1)} jt`;
  if (value >= 1_000) return `€${Math.round(value / 1_000)} rb`;
  return formatEur(value);
}

type FocusGroup = "GK" | "DF" | "MF" | "FW";
const FOCUS_LABEL: Record<FocusGroup, string> = {
  GK: "Kiper",
  DF: "Bek",
  MF: "Gelandang",
  FW: "Penyerang",
};

function PlayerThumb({ p, clubName }: { p: PlayerSummary; clubName?: string }) {
  const crest = clubName ? crestColorsForClub(clubName) : null;
  return (
    <span className="flex items-center gap-2">
      <PlayerSilhouette
        name={p.name}
        number={p.number ?? undefined}
        position={p.detail}
        primary={crest?.primary ?? "#22b45c"}
        secondary={crest?.secondary ?? "#0b3d24"}
        size={44}
      />
    </span>
  );
}

export default function RecruitmentHub({
  game,
  club,
  squad,
  onRecruitment,
  onFinalise,
}: {
  game: CareerGame;
  club: Club | null;
  squad: Player[];
  /** Simpan patch rekrutmen (shortlist / negosiasi) ke career-store. */
  onRecruitment: (patch: Partial<CareerRecruitment>) => void;
  /** Finalisasi transfer yang sudah sepakat (potong anggaran + log + inbox). */
  onFinalise: (transfer: CompletedTransfer) => void;
}) {
  const rec = game.recruitment ?? { shortlist: [], negotiations: [], completed: [] };
  const [index, setIndex] = useState<PlayerSummary[] | null>(null);
  const [clubNames, setClubNames] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [contractWage, setContractWage] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadPlayersIndex(), getClubs()])
      .then(([players, clubs]) => {
        if (cancelled) return;
        setIndex(players);
        const map: Record<string, string> = {};
        clubs.forEach((c) => {
          map[c.id] = c.name;
        });
        setClubNames(map);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Gagal memuat database pemain.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const playersById = useMemo(() => {
    const map = new Map<string, PlayerSummary>();
    (index ?? []).forEach((p) => map.set(p.id, p));
    return map;
  }, [index]);

  // Skuad efektif: skuad klub + pemain yang sudah direkrut musim ini
  // (diambil dari database via index) — rekrutan ikut dihitung di
  // Recruitment Focuses, bukan hanya di daftar "Direkrut musim ini".
  const effectiveSquad = useMemo(() => {
    const inSquad = new Set(squad.map((p) => p.id));
    const recruited = rec.completed
      .map((t) => playersById.get(t.playerId))
      .filter(
        (p): p is PlayerSummary => p !== undefined && !inSquad.has(p.id),
      );
    return [
      ...squad.map((p) => ({ position: p.position, overall: p.overall })),
      ...recruited.map((p) => ({ position: p.position, overall: p.overall })),
    ];
  }, [squad, rec.completed, playersById]);

  // Fokus rekrutmen: 3 grup posisi terlemah di skuad (rata-rata OVR nyata).
  const focuses = useMemo(() => {
    const groups: FocusGroup[] = ["GK", "DF", "MF", "FW"];
    return groups
      .map((g) => {
        const members = effectiveSquad.filter((p) => p.position === g);
        const avg =
          members.length > 0
            ? members.reduce((s, p) => s + p.overall, 0) / members.length
            : 0;
        return { group: g, avg: Math.round(avg), count: members.length };
      })
      .sort((a, b) => a.avg - b.avg)
      .slice(0, 3);
  }, [effectiveSquad]);

  // Rekomendasi: pemain luar klub, harga estimasi dalam jangkauan anggaran.
  const recommendations = useMemo(() => {
    if (!index) return [];
    const completedIds = new Set(rec.completed.map((t) => t.playerId));
    return index
      .filter(
        (p) =>
          p.clubId !== game.clubId &&
          !completedIds.has(p.id) &&
          p.marketValue > 0 &&
          p.marketValue <= Math.max(game.transferBudget, 1),
      )
      .sort((a, b) => b.overall + b.potential * 0.5 - (a.overall + a.potential * 0.5))
      .slice(0, 8);
  }, [index, game.clubId, game.transferBudget, rec.completed]);

  // Tawaran agen (SIMULASI): 3 pemain deterministik dari database.
  const agentOffers = useMemo(() => {
    if (!index) return [];
    const seed = (game.clubId ?? "free").length * 7919 + game.slot * 131;
    const pool = index.filter(
      (p) =>
        p.clubId !== game.clubId &&
        p.marketValue >= game.transferBudget * 0.25 &&
        p.marketValue <= game.transferBudget * 0.9,
    );
    if (pool.length === 0) return [];
    const picks: PlayerSummary[] = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      picks.push(pool[(seed + i * 137) % pool.length]);
    }
    return picks;
  }, [index, game.clubId, game.transferBudget, game.slot]);

  // Cakupan scouting: jumlah pemain per liga di database (nyata).
  const coverage = useMemo(() => {
    if (!index) return [];
    const counts = new Map<string, number>();
    index.forEach((p) => {
      if (p.leagueId) counts.set(p.leagueId, (counts.get(p.leagueId) ?? 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [index]);

  const shortlisted = rec.shortlist
    .map((id) => playersById.get(id))
    .filter((p): p is PlayerSummary => Boolean(p));
  const spent = rec.completed.reduce((s, t) => s + t.fee, 0);

  const activePlayer = activePlayerId ? playersById.get(activePlayerId) ?? null : null;
  const activeNegotiation = activePlayer
    ? rec.negotiations.find((n) => n.playerId === activePlayer.id) ?? null
    : null;

  // Validasi finalisasi (fee + gaji) — dihitung di sini supaya tombol
  // dan pesan error selalu konsisten. UI menolak sebelum sampai ke store;
  // finaliseTransfer di store juga menolak keras (throw) bila anggaran
  // terlampaui, jadi tidak ada lagi clamp diam-diam ke 0.
  const finalFee = activeNegotiation
    ? (activeNegotiation.lastOffer ?? activeNegotiation.askingPrice)
    : 0;
  const finalWage = activePlayer
    ? (contractWage ?? activePlayer.salary)
    : 0;
  const feeTooHigh = finalFee > game.transferBudget;
  const wageTooHigh = finalWage > game.wageBudget;

  function upsertNegotiation(next: CareerNegotiation) {
    const others = rec.negotiations.filter((n) => n.playerId !== next.playerId);
    onRecruitment({ negotiations: [...others, next] });
  }

  function openNegotiation(p: PlayerSummary) {
    setActivePlayerId(p.id);
    setContractWage(null);
    if (!rec.negotiations.some((n) => n.playerId === p.id)) {
      const agentName = `Agen ${p.name.split(" ").slice(-1)[0]}`;
      const msg: NegotiationChatMessage = {
        from: "agen",
        text: `${agentName}: ${clubNames[p.clubId ?? ""] ?? "Klubnya"} meminta ${formatEur(p.marketValue)} untuk ${p.name} (${p.detail}, OVR ${p.overall}). Harga ini estimasi game dari database 2026/27. Silakan tawar.`,
        date: game.currentDate,
      };
      upsertNegotiation({
        playerId: p.id,
        playerName: p.name,
        playerDetail: p.detail,
        playerNationality: p.nationality,
        overall: p.overall,
        askingPrice: p.marketValue,
        lastOffer: null,
        mood: 50,
        stage: "menawar",
        chat: [msg],
      });
    }
  }

  function makeOffer(p: PlayerSummary, n: CareerNegotiation, amount: number) {
    const agentName = `Agen ${p.name.split(" ").slice(-1)[0]}`;
    const chat: NegotiationChatMessage[] = [
      ...n.chat,
      { from: "kamu", text: `Kamu: Saya tawar ${formatEur(amount)} untuk ${p.name}.`, date: game.currentDate },
    ];
    if (amount >= n.askingPrice) {
      chat.push({
        from: "agen",
        text: `${agentName}: Sepakat di ${formatEur(amount)}. Sekarang bicarakan kontrak — gaji dan durasi.`,
        date: game.currentDate,
      });
      upsertNegotiation({
        ...n,
        lastOffer: amount,
        mood: Math.min(100, n.mood + 10),
        stage: "sepakat",
        chat,
      });
      setContractWage(p.salary);
      return;
    }
    const ratio = amount / Math.max(1, n.askingPrice);
    if (ratio >= 0.9) {
      const counter = Math.round(n.askingPrice * 0.95);
      chat.push({
        from: "agen",
        text: `${agentName}: Hampir sepakat. Turun sedikit — ${formatEur(counter)} dan deal.`,
        date: game.currentDate,
      });
      upsertNegotiation({
        ...n,
        lastOffer: amount,
        askingPrice: counter,
        mood: Math.min(100, n.mood + 12),
        chat,
      });
    } else if (ratio >= 0.75) {
      chat.push({
        from: "agen",
        text: `${agentName}: Masih jauh dari harga yang diminta. Naikkan tawaranmu — ${formatEur(n.askingPrice)} adalah harga wajar (estimasi game).`,
        date: game.currentDate,
      });
      upsertNegotiation({
        ...n,
        lastOffer: amount,
        mood: Math.max(0, n.mood - 5),
        chat,
      });
    } else {
      const mood = Math.max(0, n.mood - 18);
      if (mood <= 15) {
        chat.push({
          from: "agen",
          text: `${agentName}: Tawaran ini tidak serius. Saya tinggalkan meja negosiasi — hubungi saya lagi bila kamu serius.`,
          date: game.currentDate,
        });
        upsertNegotiation({ ...n, lastOffer: amount, mood, stage: "gagal", chat });
      } else {
        chat.push({
          from: "agen",
          text: `${agentName}: Tidak. Harga tetap ${formatEur(n.askingPrice)}. Jangan buang waktu kami dengan tawaran rendah.`,
          date: game.currentDate,
        });
        upsertNegotiation({ ...n, lastOffer: amount, mood, chat });
      }
    }
  }

  function toggleShortlist(p: PlayerSummary) {
    const has = rec.shortlist.includes(p.id);
    onRecruitment({
      shortlist: has
        ? rec.shortlist.filter((id) => id !== p.id)
        : [...rec.shortlist, p.id],
    });
  }

  function playerRow(p: PlayerSummary) {
    const crest = clubNames[p.clubId ?? ""]
      ? crestColorsForClub(clubNames[p.clubId ?? ""])
      : null;
    return (
      <li key={p.id} className="cl-recruit-row">
        <PlayerThumb p={p} clubName={clubNames[p.clubId ?? ""]} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            {p.name}{" "}
            <span className="font-semibold text-[var(--cl-text-2)]">
              ({p.detail} · OVR {p.overall} · Pot {p.potential})
            </span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--cl-text-2)]">
            {crest && (
              <ClubCrest
                name={clubNames[p.clubId ?? ""] ?? "Klub"}
                primary={crest.primary}
                secondary={crest.secondary}
                shape={crest.shape}
                pattern={crest.pattern}
                size={18}
              />
            )}
            <span>{clubNames[p.clubId ?? ""] ?? "Tanpa klub"}</span>
            <FlagChip code={countryCodeFor(p.nationality)} name={p.nationality} size={16} />
            <span>{p.nationality}</span>
            <span>· Nilai {formatEurShort(p.marketValue)} (estimasi game)</span>
          </span>
        </span>
        <span className="flex flex-none gap-2">
          <button
            type="button"
            className="cl-btn-ghost"
            style={{ padding: "7px 12px", fontSize: 13 }}
            onClick={() => toggleShortlist(p)}
            aria-pressed={rec.shortlist.includes(p.id)}
            data-testid={`shortlist-${p.id}`}
          >
            {rec.shortlist.includes(p.id) ? "★ Shortlist" : "☆ Shortlist"}
          </button>
          <button
            type="button"
            className="cl-btn-primary"
            style={{ padding: "7px 12px", fontSize: 13 }}
            onClick={() => openNegotiation(p)}
            data-testid={`negotiate-${p.id}`}
          >
            Negosiasi
          </button>
        </span>
      </li>
    );
  }

  return (
    <div data-testid="recruitment-hub">
      <p className="text-xs text-[var(--cl-text-2)]">
        Recruitment Hub — rekomendasi dari database 2026/27 (7.977 pemain · 250 klub).
        Nilai pemain dan gaji adalah estimasi game, bukan harga resmi. Negosiasi
        agen adalah simulasi.
      </p>
      {loadError && (
        <p role="alert" className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          Database pemain gagal dimuat: {loadError}
        </p>
      )}

      {/* Anggaran + fokus + cakupan */}
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <section className="cl-career-panel">
          <h3 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Anggaran</h3>
          <p className="mt-2 text-2xl font-black" data-testid="recruit-budget">{formatEur(game.transferBudget)}</p>
          <p className="text-xs text-[var(--cl-text-2)]">Anggaran transfer tersisa</p>
          <dl className="mt-3 grid gap-1 text-sm">
            <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Gaji/tahun</dt><dd className="font-bold">{formatEur(game.wageBudget)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Belanja musim ini</dt><dd className="font-bold">{formatEur(spent)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Klub</dt><dd className="font-bold">{club?.name ?? game.clubName ?? "—"}</dd></div>
          </dl>
        </section>
        <section className="cl-career-panel">
          <h3 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Recruitment Focuses</h3>
          <ul className="mt-2 grid gap-2">
            {focuses.map((f) => (
              <li key={f.group} className="flex items-center justify-between gap-2 text-sm">
                <span className="font-bold">
                  {FOCUS_LABEL[f.group]} — {f.count} pemain
                </span>
                <span className="rounded-lg bg-[var(--cl-surface-2)] px-2 py-1 text-xs font-bold">
                  Rata-rata OVR {f.avg}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--cl-text-2)]">
            Dihitung dari rata-rata OVR skuadmu per posisi — posisi terlemah
            jadi prioritas rekrutmen. Pemain yang direkrut musim ini ikut
            dihitung.
          </p>
        </section>
        <section className="cl-career-panel">
          <h3 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Scouting Coverage</h3>
          <ul className="mt-2 grid gap-1 text-sm">
            {coverage.map(([leagueId, count]) => (
              <li key={leagueId} className="flex justify-between gap-2">
                <span>{leagueId}</span>
                <span className="font-bold">{count.toLocaleString("id-ID")} pemain</span>
              </li>
            ))}
            {coverage.length === 0 && (
              <li className="text-[var(--cl-text-2)]">Memuat database…</li>
            )}
          </ul>
          <p className="mt-2 text-xs text-[var(--cl-text-2)]">
            Seluruh database terbuka untuk scouting — tidak ada liga yang tertutup.
          </p>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        {/* Rekomendasi + tawaran agen */}
        <div className="grid gap-4">
          <section className="cl-career-panel">
            <h3 className="text-lg font-black">Rekomendasi Untukmu</h3>
            {!index ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">Memuat database pemain…</p>
            ) : recommendations.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Tidak ada rekomendasi dalam jangkauan anggaranmu saat ini.
                Naikkan anggaran (naik kesulitan tidak menambah anggaran —
                reputasi klub yang menentukan).
              </p>
            ) : (
              <ul className="mt-2 grid gap-2">{recommendations.map(playerRow)}</ul>
            )}
          </section>
          <section className="cl-career-panel">
            <h3 className="text-lg font-black">Agent Offers <span className="cl-career-tag sim ml-1">SIMULASI</span></h3>
            <p className="mt-1 text-xs text-[var(--cl-text-2)]">
              Agen menawarkan pemain dari database — tawaran ini dihasilkan
              mesin game, bukan tawaran nyata.
            </p>
            {!index ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">Memuat…</p>
            ) : agentOffers.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Tidak ada tawaran agen dalam jangkauan anggaranmu saat ini.
              </p>
            ) : (
              <ul className="mt-2 grid gap-2">{agentOffers.map(playerRow)}</ul>
            )}
          </section>
        </div>

        {/* Shortlist + negosiasi SMS + transfer selesai */}
        <div className="grid gap-4">
          <section className="cl-career-panel">
            <h3 className="text-lg font-black">Shortlist ({shortlisted.length})</h3>
            {shortlisted.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Shortlist kosong. Tandai pemain dari rekomendasi atau tawaran
                agen untuk memantaunya.
              </p>
            ) : (
              <ul className="mt-2 grid gap-2">{shortlisted.map(playerRow)}</ul>
            )}
            {rec.completed.length > 0 && (
              <>
                <h4 className="mt-4 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                  Direkrut musim ini ({rec.completed.length})
                </h4>
                <ul className="mt-2 grid gap-1 text-sm">
                  {rec.completed.map((t) => (
                    <li key={t.playerId} className="flex justify-between gap-2 rounded-lg border border-[var(--cl-line)] px-3 py-2">
                      <span>{t.playerName} ({t.playerDetail} · OVR {t.overall})</span>
                      <span className="font-bold">{formatEurShort(t.fee)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                  Transfer tercatat di kariermu (anggaran terpotong, log + inbox
                  diperbarui). Skuad laga memakai database klub — pemain rekrutan
                  tampil di sini dan di Skuad dengan tag &quot;Direkrut&quot;.
                </p>
              </>
            )}
          </section>

          <section className="cl-career-panel" data-testid="negotiation-panel">
            <h3 className="text-lg font-black">Negosiasi Transfer</h3>
            {!activePlayer || !activeNegotiation ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Pilih &quot;Negosiasi&quot; pada pemain untuk membuka chat SMS
                dengan agennya — seperti negosiasi di FM26. Tawaranmu mengubah
                mood agen: tawar terlalu rendah dan ia meninggalkan meja.
              </p>
            ) : (
              <div>
                <div className="mt-2 flex items-center gap-3">
                  <PlayerThumb p={activePlayer} clubName={clubNames[activePlayer.clubId ?? ""]} />
                  <div>
                    <p className="font-black">{activePlayer.name}</p>
                    <p className="text-xs text-[var(--cl-text-2)]">
                      {activePlayer.detail} · OVR {activePlayer.overall} ·{" "}
                      {clubNames[activePlayer.clubId ?? ""] ?? "Tanpa klub"} · Nilai {formatEur(activePlayer.marketValue)} (estimasi game)
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <GameGauge
                    label="Mood agen"
                    value={activeNegotiation.mood}
                    showValue
                    testId="negotiation-mood"
                  />
                  <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                    Harga diminta: <strong className="text-[var(--cl-text)]">{formatEur(activeNegotiation.askingPrice)}</strong>
                    {activeNegotiation.lastOffer !== null && (
                      <> · Tawaran terakhirmu: <strong className="text-[var(--cl-text)]">{formatEur(activeNegotiation.lastOffer)}</strong></>
                    )}
                  </p>
                </div>
                <div className="cl-chat mt-3" aria-live="polite">
                  {activeNegotiation.chat.map((m, i) => (
                    <p key={i} className={`cl-chat-bubble ${m.from === "kamu" ? "mine" : "theirs"}`}>
                      {m.text}
                    </p>
                  ))}
                </div>
                {activeNegotiation.stage === "menawar" && (
                  <div className="mt-3 grid gap-2">
                    <button
                      type="button"
                      className="cl-career-choice"
                      onClick={() => makeOffer(activePlayer, activeNegotiation, Math.round(activeNegotiation.askingPrice * 0.7))}
                      data-testid="offer-low"
                    >
                      Tawar {formatEur(Math.round(activeNegotiation.askingPrice * 0.7))} (70% harga)
                    </button>
                    <button
                      type="button"
                      className="cl-career-choice"
                      onClick={() => makeOffer(activePlayer, activeNegotiation, Math.round(activeNegotiation.askingPrice * 0.85))}
                      data-testid="offer-mid"
                    >
                      Tawar {formatEur(Math.round(activeNegotiation.askingPrice * 0.85))} (85% harga)
                    </button>
                    <button
                      type="button"
                      className="cl-career-choice"
                      onClick={() => makeOffer(activePlayer, activeNegotiation, activeNegotiation.askingPrice)}
                      data-testid="offer-full"
                    >
                      Terima harga {formatEur(activeNegotiation.askingPrice)}
                    </button>
                  </div>
                )}
                {activeNegotiation.stage === "sepakat" && (
                  <div className="mt-3">
                    <p className="text-sm font-bold">Kontrak — harga sepakat, sekarang gaji:</p>
                    <div className="mt-2">
                      <GameSelect
                        label="Gaji per tahun (estimasi game)"
                        options={[
                          { value: String(Math.round(activePlayer.salary * 0.9)), label: `${formatEur(activePlayer.salary * 0.9)} (hemat)` },
                          { value: String(activePlayer.salary), label: `${formatEur(activePlayer.salary)} (standar)` },
                          { value: String(Math.round(activePlayer.salary * 1.2)), label: `${formatEur(activePlayer.salary * 1.2)} (murah hati)` },
                        ]}
                        value={contractWage !== null ? String(contractWage) : String(activePlayer.salary)}
                        onChange={(v) => setContractWage(Number(v))}
                      />
                    </div>
                    <button
                      type="button"
                      className="cl-btn-primary mt-3 w-full justify-center"
                      disabled={feeTooHigh || wageTooHigh}
                      onClick={() =>
                        onFinalise({
                          playerId: activePlayer.id,
                          playerName: activePlayer.name,
                          playerDetail: activePlayer.detail,
                          playerNationality: activePlayer.nationality,
                          overall: activePlayer.overall,
                          fee: activeNegotiation.lastOffer ?? activeNegotiation.askingPrice,
                          wage: contractWage ?? activePlayer.salary,
                          date: game.currentDate,
                        })
                      }
                      data-testid="finalise-deal"
                    >
                      Selesaikan transfer — {formatEur(activeNegotiation.lastOffer ?? activeNegotiation.askingPrice)}
                    </button>
                    <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                      Menyelesaikan transfer memotong anggaran transfer sebesar{" "}
                      {formatEur(finalFee)} dan gaji {formatEur(finalWage)}/tahun
                      dari anggaran gaji ({formatEur(game.wageBudget)} tersisa).
                      {` ${activePlayer.name} langsung bergabung dengan ${club?.name ?? game.clubName ?? "klubmu"}.`}
                    </p>
                    {feeTooHigh && (
                      <p className="mt-2 text-sm text-red-300">
                        Anggaran transfermu tidak cukup untuk biaya ini.
                      </p>
                    )}
                    {wageTooHigh && (
                      <p className="mt-2 text-sm text-red-300">
                        Gaji {formatEur(finalWage)}/tahun melebihi anggaran gaji
                        tersisa ({formatEur(game.wageBudget)}). Pilih gaji lebih
                        rendah di atas, atau batalkan transfer ini.
                      </p>
                    )}
                  </div>
                )}
                {activeNegotiation.stage === "selesai" && (
                  <div className="mt-3 rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] p-3">
                    <p className="text-sm font-semibold">
                      Transfer selesai: {activePlayer.name} bergabung dengan{" "}
                      {club?.name ?? game.clubName ?? "klubmu"} seharga{" "}
                      {formatEur(activeNegotiation.finalFee ?? activeNegotiation.lastOffer ?? activeNegotiation.askingPrice)}.
                    </p>
                    <p className="mt-2 flex flex-wrap gap-4 text-sm">
                      <Link href="/squad?shell=1" className="font-bold underline">
                        Lihat skuad →
                      </Link>
                      <Link href="/game/career/hub" className="font-bold underline">
                        Lihat log transfer →
                      </Link>
                    </p>
                  </div>
                )}
                {activeNegotiation.stage === "gagal" && (
                  <div className="mt-3">
                    <p className="text-sm text-[var(--cl-text-2)]">
                      Agen meninggalkan meja negosiasi. Kamu bisa membuka
                      negosiasi baru — mood agen kembali netral.
                    </p>
                    <button
                      type="button"
                      className="cl-btn-ghost mt-2"
                      onClick={() => {
                        const fresh: CareerNegotiation = {
                          ...activeNegotiation,
                          askingPrice: activePlayer.marketValue,
                          lastOffer: null,
                          mood: 50,
                          stage: "menawar",
                          chat: [
                            {
                              from: "agen",
                              text: `Agen ${activePlayer.name.split(" ").slice(-1)[0]}: Baik, kita mulai dari awal. Harga tetap ${formatEur(activePlayer.marketValue)} (estimasi game).`,
                              date: game.currentDate,
                            },
                          ],
                        };
                        upsertNegotiation(fresh);
                      }}
                      data-testid="renegotiate"
                    >
                      Buka negosiasi baru
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="cl-btn-ghost mt-3"
                  onClick={() => setActivePlayerId(null)}
                >
                  Tutup negosiasi
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
