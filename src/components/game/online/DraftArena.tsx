// COACHLINE Phase 3 — Draft Arena (ONLINE-HONEST, Gelombang 2B).
//
// Draft LOKAL yang berfungsi penuh: pool dari database nyata, pick
// bergantian melawan rival AI LOKAL (bukan pemain online), skuad
// tersimpan di localStorage (coachline:game:draft:*).
//
// JUJUR: turnamen draft antar pemain butuh server (spec-only).
// Skuad hasil draft BISA dimainkan vs AI (INTEGRATE-B): tombol
// "Main vs AI" membangun MatchConfig dengan pemain draft lengkap
// (src/lib/play/draft-match.ts) dan membukanya di match shell utama,
// yang memakai pemain eksplisit apa adanya (src/lib/play/match-squads.ts).
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getClubs,
  getPlayerById,
  getPlayersByClub,
  loadPlayersIndex,
} from "@/lib/data/loader";
import type { Club } from "@/lib/data/types";
import { newMatchId, saveMatchConfig } from "@/lib/play/match-store";
import {
  buildDraftMatchConfig,
  pickDraftOpponentClubId,
} from "@/lib/play/draft-match";
import { GameSelect } from "@/components/game/ui-kit";
import { RCheck } from "../r-icons";
import {
  buildSquadRecord,
  clearActiveDraft,
  createDraft,
  deleteSquadRecord,
  draftFormations,
  draftFormationSlots,
  DRAFT_SQUAD_SIZE,
  filledCount,
  isDraftComplete,
  loadActiveDraft,
  loadSavedSquads,
  nextEmptySlot,
  pickPlayer,
  saveActiveDraft,
  saveSquadRecord,
  slotPosition,
  toDraftPoolPlayer,
  type DraftPoolPlayer,
  type DraftSquadRecord,
  type DraftState,
} from "./draft-logic";

const MAX_LIST = 40;

export default function DraftArena() {
  const router = useRouter();
  const [pool, setPool] = useState<DraftPoolPlayer[] | null>(null);
  const [clubs, setClubs] = useState<Map<string, string>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState<DraftState | null>(null);
  const [saved, setSaved] = useState<DraftSquadRecord[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const [pickError, setPickError] = useState<string | null>(null);
  const [createName, setCreateName] = useState("Draft XI");
  const [createFormation, setCreateFormation] = useState("4-4-2");
  const [justSavedId, setJustSavedId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  useEffect(() => {
    setActive(loadActiveDraft());
    setSaved(loadSavedSquads());
    loadPlayersIndex()
      .then((players) => setPool(players.map(toDraftPoolPlayer)))
      .catch(() =>
        setLoadError(
          "Gagal memuat database pemain. Coba muat ulang halaman."
        ),
      );
    getClubs()
      .then((list: Club[]) =>
        setClubs(new Map(list.map((c) => [c.id, c.name]))),
      )
      .catch(() => setClubs(new Map()));
  }, []);

  // Draft aktif tersimpan tiap kali berubah (refresh tidak menghilangkan progres).
  useEffect(() => {
    if (active) saveActiveDraft(active);
  }, [active]);

  const slots = useMemo(
    () => (active ? draftFormationSlots(active.formationId) : []),
    [active],
  );

  const takenIds = useMemo(() => {
    const taken = new Set<string>();
    if (!active) return taken;
    for (const p of active.userPicks) taken.add(p.playerId);
    for (const id of active.rivalPicks) taken.add(id);
    return taken;
  }, [active]);

  const slotPlayer = useCallback(
    (slotIndex: number): DraftPoolPlayer | undefined => {
      if (!active || !pool) return undefined;
      const pick = active.userPicks.find((p) => p.slotIndex === slotIndex);
      if (!pick) return undefined;
      return pool.find((p) => p.id === pick.playerId);
    },
    [active, pool],
  );

  const rivalLastPick = useMemo(() => {
    if (!active?.rivalLastPick || !pool) return null;
    return pool.find((p) => p.id === active.rivalLastPick) ?? null;
  }, [active, pool]);

  // Daftar pemain untuk slot terpilih: posisi cocok + belum diambil,
  // cari nama, urut overall tertinggi, tampilkan 40 teratas.
  const candidates = useMemo(() => {
    if (!active || !pool || selectedSlot === null) return [];
    const pos = slotPosition(active.formationId, selectedSlot);
    if (!pos) return [];
    const q = search.trim().toLowerCase();
    return pool
      .filter((p) => {
        if (p.position !== pos) return false;
        if (takenIds.has(p.id)) return false;
        if (q && !p.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name))
      .slice(0, MAX_LIST);
  }, [active, pool, selectedSlot, search, takenIds]);

  const candidatesTotal = useMemo(() => {
    if (!active || !pool || selectedSlot === null) return 0;
    const pos = slotPosition(active.formationId, selectedSlot);
    if (!pos) return 0;
    const q = search.trim().toLowerCase();
    return pool.filter((p) => {
      if (p.position !== pos) return false;
      if (takenIds.has(p.id)) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    }).length;
  }, [active, pool, selectedSlot, search, takenIds]);

  function startDraft() {
    const draft = createDraft(createName, createFormation);
    setActive(draft);
    setSelectedSlot(0);
    setPickError(null);
    setJustSavedId(null);
    saveActiveDraft(draft);
  }

  function handlePick(player: DraftPoolPlayer) {
    if (!active || !pool || selectedSlot === null) return;
    const res = pickPlayer(active, selectedSlot, player, pool);
    if (!res.ok) {
      setPickError(res.error);
      return;
    }
    setPickError(null);
    setActive(res.state);
    setSelectedSlot(nextEmptySlot(res.state));
  }

  function cancelDraft() {
    clearActiveDraft();
    setActive(null);
    setSelectedSlot(null);
    setPickError(null);
  }

  // O2: klik slot yang sudah terisi mengosongkannya (pick dibatalkan,
  // pemain kembali tersedia) dan memilih slot itu — salah pick tidak
  // lagi memaksa ulang draft dari nol. Pick rival yang sudah terjadi
  // tetap berlaku: pemain yang diambil rival tidak kembali.
  function clearSlot(slotIndex: number) {
    if (!active) return;
    setActive({
      ...active,
      userPicks: active.userPicks.filter((p) => p.slotIndex !== slotIndex),
    });
    setSelectedSlot(slotIndex);
    setPickError(null);
  }

  function saveDraft() {
    if (!active || !pool) return;
    const record = buildSquadRecord(active, pool);
    if (!record) {
      setPickError("Draft belum lengkap (11 pemain) — belum bisa disimpan.");
      return;
    }
    setSaved(saveSquadRecord(record));
    setJustSavedId(record.id);
    clearActiveDraft();
    setActive(null);
    setSelectedSlot(null);
  }

  function deleteSaved(id: string) {
    setSaved(deleteSquadRecord(id));
    if (justSavedId === id) setJustSavedId(null);
  }

  /**
   * Mainkan skuad draft vs AI di match shell utama (/match/[id]).
   * INTEGRATE-B: pemain draft dimuat lengkap (getPlayerById) lalu dibawa
   * sebagai `players` eksplisit di MatchConfig — match shell memakainya
   * apa adanya, tanpa pemain sintetis bernama ID. Lawan AI = klub nyata
   * (deterministik per skuad, lihat pickDraftOpponentClubId).
   */
  async function playDraftVsAi(squad: DraftSquadRecord) {
    setPlayingId(squad.id);
    setPlayError(null);
    try {
      const ordered = [...squad.picks].sort((a, b) => a.slotIndex - b.slotIndex);
      const loaded = await Promise.all(
        ordered.map((pick) => getPlayerById(pick.playerId)),
      );
      const homePlayers = loaded.filter(
        (p): p is NonNullable<typeof p> => p !== undefined,
      );
      if (homePlayers.length !== 11) {
        throw new Error(
          `Hanya ${homePlayers.length}/11 pemain draft yang bisa dimuat lengkap — skuad tidak dimainkan.`,
        );
      }
      const clubs = await getClubs();
      const opponentId = pickDraftOpponentClubId(squad);
      const awayClub =
        clubs.find((c) => c.id === opponentId) ??
        clubs.find((c) => c.id === "premier-league:arsenal");
      if (!awayClub) throw new Error("Database klub tidak bisa dimuat.");
      const awaySquad = await getPlayersByClub(awayClub.id);
      const config = buildDraftMatchConfig({
        record: squad,
        homePlayers,
        awayClub,
        awaySquad,
      });
      const matchId = newMatchId();
      saveMatchConfig(matchId, config);
      router.push(`/match/${matchId}`);
    } catch (err) {
      setPlayError(
        err instanceof Error
          ? err.message
          : "Gagal menyiapkan pertandingan draft vs AI.",
      );
    } finally {
      setPlayingId(null);
    }
  }

  const clubName = (player: DraftPoolPlayer): string =>
    (player.clubId && clubs.get(player.clubId)) ?? "Tanpa klub";

  /* ------------------------- tampilan ------------------------- */

  if (loadError) {
    return (
      <div className="cl-online-panel cl-glass" data-testid="draft-arena">
        <h2>Draft Arena</h2>
        <p className="cl-online-error">{loadError}</p>
      </div>
    );
  }

  if (!pool) {
    return (
      <div className="cl-online-panel cl-glass" data-testid="draft-arena">
        <h2>Draft Arena</h2>
        <p className="cl-online-hint">Memuat database pemain (7.977 pemain)…</p>
      </div>
    );
  }

  // --- Belum ada draft aktif: buat draft baru + daftar skuad tersimpan.
  if (!active) {
    return (
      <div className="cl-online-panel cl-glass" data-testid="draft-arena">
        <h2>Draft Arena</h2>
        <p className="cl-online-hint">
          Bangun Starting XI dari database pemain nyata — pick bergantian
          melawan <strong>Rival (AI Lokal)</strong>. Bukan pemain online
          sungguhan: tidak ada server, tidak ada lawan manusia di sini.
          Turnamen draft antar pemain masih &ldquo;Segera Hadir — Butuh
          Server&rdquo;.
        </p>

        <div className="cl-online-field">
          <label htmlFor="draft-name">Nama skuad draft</label>
          <input
            id="draft-name"
            data-testid="draft-name"
            className="cl-online-input"
            value={createName}
            maxLength={40}
            onChange={(e) => setCreateName(e.target.value)}
          />
        </div>
        <div className="cl-online-field">
          <GameSelect
            label="Formasi"
            value={createFormation}
            testId="draft-formation"
            options={draftFormations().map((f) => ({ value: f.id, label: f.name }))}
            onChange={(v) => setCreateFormation(v)}
          />
          <p className="cl-online-hint">
            Formasi menentukan posisi tiap slot. Setelah draft dimulai,
            formasi tidak bisa diubah — buat draft baru untuk formasi lain.
          </p>
        </div>
        <button
          type="button"
          data-testid="draft-start"
          className="cl-online-primary"
          onClick={startDraft}
        >
          Mulai Draft
        </button>

        <div className="cl-online-saved" data-testid="draft-saved-list">
          <h3 className="cl-online-section-title">Skuad Draft Tersimpan</h3>
          {saved.length === 0 ? (
            <p className="cl-online-hint">
              Belum ada skuad draft tersimpan. Selesaikan satu draft (11
              pemain) lalu simpan — skuad tetap ada walau halaman di-refresh.
            </p>
          ) : (
            <SavedSquads
              saved={saved}
              clubName={clubName}
              justSavedId={justSavedId}
              onDelete={deleteSaved}
              onPlayVsAi={playDraftVsAi}
              playingId={playingId}
              playError={playError}
            />
          )}
        </div>
      </div>
    );
  }

  // --- Draft selesai: ringkasan + simpan.
  if (isDraftComplete(active)) {
    const record = buildSquadRecord(active, pool);
    return (
      <div className="cl-online-panel cl-glass" data-testid="draft-arena">
        <h2 data-testid="draft-complete">Draft Selesai — {active.name}</h2>
        <p className="cl-online-hint">
          Starting XI lengkap ({active.formationId}). Rival AI lokal mengambil{" "}
          {active.rivalPicks.length} pemain selama draft. Simpan skuad agar
          tetap ada setelah refresh.
        </p>
        {record && (
          <>
            <p className="cl-online-progress">
              Rata-rata overall XI: {record.avgOverall} (estimasi game)
            </p>
            <div className="cl-online-saved-xi">
              {record.players.map((p) => {
                const pick = record.picks.find(
                  (x) => x.playerId === p.id,
                );
                const slot = pick ? slots[pick.slotIndex] : undefined;
                return (
                  <div key={p.id}>
                    {slot?.detail ?? p.detail} — {p.name} ({p.overall})
                  </div>
                );
              })}
            </div>
          </>
        )}
        {pickError && <p className="cl-online-error">{pickError}</p>}
        <button
          type="button"
          data-testid="draft-save"
          className="cl-online-primary"
          onClick={saveDraft}
        >
          Simpan Skuad Draft
        </button>
        <button
          type="button"
          className="cl-online-ghost"
          onClick={cancelDraft}
        >
          Buang Draft
        </button>

        <div className="cl-online-saved" data-testid="draft-saved-list">
          <h3 className="cl-online-section-title">Skuad Draft Tersimpan</h3>
          {saved.length === 0 ? (
            <p className="cl-online-hint">Belum ada skuad tersimpan.</p>
          ) : (
            <SavedSquads
              saved={saved}
              clubName={clubName}
              justSavedId={justSavedId}
              onDelete={deleteSaved}
              onPlayVsAi={playDraftVsAi}
              playingId={playingId}
              playError={playError}
            />
          )}
        </div>
      </div>
    );
  }

  // --- Draft berjalan.
  const selectedPos =
    selectedSlot !== null ? slotPosition(active.formationId, selectedSlot) : null;
  return (
    <div className="cl-online-panel cl-glass" data-testid="draft-arena">
      <h2>
        Draft Arena — {active.name} ({active.formationId})
      </h2>
      <p className="cl-online-hint">
        Klik slot di lapangan, lalu pilih pemain. Setelah tiap pilihanmu,
        Rival (AI Lokal) otomatis mengambil pemain terbaik yang tersisa —
        pemain yang sudah diambil rival tidak bisa kamu pilih lagi. Klik
        slot yang sudah terisi untuk mengosongkannya dan mengganti pick.
      </p>

      <p className="cl-online-progress" data-testid="draft-progress">
        Starting XI: {filledCount(active)}/{DRAFT_SQUAD_SIZE}
      </p>
      <div className="cl-online-progress-bar" aria-hidden="true">
        <span
          style={{ width: `${(filledCount(active) / DRAFT_SQUAD_SIZE) * 100}%` }}
        />
      </div>

      <div className="cl-online-draft-grid">
        <div
          className="cl-online-pitch"
          role="group"
          aria-label="Lapangan draft"
        >
          {slots.map((slot, i) => {
            const p = slotPlayer(i);
            return (
              <button
                key={i}
                type="button"
                data-testid={`draft-slot-${i}`}
                aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                onClick={() => (p ? clearSlot(i) : setSelectedSlot(i))}
                style={{ left: `${slot.x}%`, top: `${100 - slot.y}%` }}
                className={`cl-online-slot ${
                  selectedSlot === i ? "cl-online-slot--selected" : ""
                } ${p ? "cl-online-slot--filled" : "cl-online-slot--empty"}`}
              >
                {slot.detail}
                <small>{p ? p.name : "— kosong —"}</small>
              </button>
            );
          })}
        </div>

        <div className="cl-online-side">
          <h3>
            {selectedSlot !== null && selectedPos
              ? `Slot ${selectedSlot + 1} — ${slots[selectedSlot].detail} (${selectedPos})`
              : "Pilih slot di lapangan"}
          </h3>
          <div className="cl-online-field">
            <input
              type="search"
              data-testid="draft-search"
              className="cl-online-input"
              placeholder="Cari nama pemain…"
              aria-label="Cari pemain"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={selectedSlot === null}
            />
          </div>
          {selectedSlot === null ? (
            <p className="cl-online-hint">
              Klik slot di lapangan untuk memilih pemain — klik slot terisi
              untuk mengosongkannya dan mengganti pick.
            </p>
          ) : (
            <>
              <p className="cl-online-hint">
                Menampilkan {candidates.length} dari {candidatesTotal} pemain{" "}
                {selectedPos} yang masih tersedia (urut overall tertinggi).
              </p>
              <div className="cl-online-player-list">
                {candidates.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid="draft-player-pick"
                    data-player-id={p.id}
                    onClick={() => handlePick(p)}
                    className="cl-online-player"
                  >
                    <span>
                      <span className="cl-online-player-name">
                        {p.number ? `#${p.number} ` : ""}
                        {p.name}
                      </span>
                      <span className="cl-online-player-meta">
                        {p.detail} · {clubName(p)}
                        {p.age !== null ? ` · ${p.age} th` : ""}
                      </span>
                    </span>
                    <span className="cl-online-player-ovr">{p.overall}</span>
                  </button>
                ))}
                {candidates.length === 0 && (
                  <p className="cl-online-hint">
                    Tidak ada pemain {selectedPos} yang cocok / tersisa.
                  </p>
                )}
              </div>
            </>
          )}
          {pickError && <p className="cl-online-error">{pickError}</p>}
          <div className="cl-online-rival" data-testid="draft-rival">
            <strong>Rival (AI Lokal)</strong> — {active.rivalPicks.length}{" "}
            pemain diambil.
            {rivalLastPick ? (
              <>
                {" "}
                Terakhir diambil: {rivalLastPick.name} ({rivalLastPick.detail},{" "}
                {rivalLastPick.overall}).
              </>
            ) : (
              " Belum mengambil pemain."
            )}
            <br />
            Rival ini AI lokal di perangkatmu — bukan pemain online.
          </div>
          <button
            type="button"
            className="cl-online-ghost"
            onClick={cancelDraft}
          >
            Batalkan Draft
          </button>
        </div>
      </div>

      <div className="cl-online-saved" data-testid="draft-saved-list">
        <h3 className="cl-online-section-title">Skuad Draft Tersimpan</h3>
        {saved.length === 0 ? (
          <p className="cl-online-hint">Belum ada skuad tersimpan.</p>
        ) : (
          <SavedSquads
            saved={saved}
            clubName={clubName}
            justSavedId={justSavedId}
            onDelete={deleteSaved}
            onPlayVsAi={playDraftVsAi}
            playingId={playingId}
            playError={playError}
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------- skuad tersimpan ------------------------- */

function SavedSquads({
  saved,
  clubName,
  justSavedId,
  onDelete,
  onPlayVsAi,
  playingId,
  playError,
}: {
  saved: DraftSquadRecord[];
  clubName: (p: DraftPoolPlayer) => string;
  justSavedId: string | null;
  onDelete: (id: string) => void;
  onPlayVsAi: (squad: DraftSquadRecord) => void;
  playingId: string | null;
  playError: string | null;
}) {
  return (
    <div className="cl-online-saved-list">
      {/* O3: error "Main vs AI" dirender SEKALI di atas daftar — sebelumnya
          dirender di dalam map, jadi muncul berulang di bawah tiap kartu. */}
      {playError && (
        <p className="cl-online-error" data-testid="draft-play-error">
          {playError}
        </p>
      )}
      {saved.map((s) => (
        <article
          key={s.id}
          className="cl-online-saved-card"
          data-testid={`draft-saved-${s.id}`}
        >
          <h4>
            {s.name}
            {justSavedId === s.id ? (<> — tersimpan <RCheck size={13} /></>) : ""}
          </h4>
          <p className="cl-online-saved-meta">
            Formasi {s.formationId} · 11 pemain · Rata-rata overall{" "}
            {s.avgOverall} (estimasi game) · Disimpan{" "}
            {new Date(s.createdAt).toLocaleDateString("id-ID")}
          </p>
          <div className="cl-online-saved-xi">
            {s.players.map((p) => {
              const pick = s.picks.find((x) => x.playerId === p.id);
              return (
                <div key={p.id}>
                  {pick !== undefined
                    ? `${p.detail} — ${p.name} (${p.overall})`
                    : `${p.name} (${p.overall})`}
                  <span className="cl-online-player-meta">
                    {" "}
                    · {clubName(p)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="cl-online-saved-actions">
            <button
              type="button"
              data-testid="draft-play-vs-ai"
              className="cl-online-link-btn"
              disabled={playingId === s.id}
              onClick={() => onPlayVsAi(s)}
            >
              {playingId === s.id
                ? "Menyiapkan pertandingan…"
                : "Main vs AI →"}
            </button>
            <button
              type="button"
              data-testid={`draft-delete-${s.id}`}
              className="cl-online-delete-btn"
              onClick={() => onDelete(s.id)}
            >
              Hapus
            </button>
          </div>
          <p className="cl-online-note">
            Tombol &ldquo;Main vs AI&rdquo; memainkan skuad draft ini apa adanya
            di match shell utama (/match/[id], Coach Mode) melawan satu klub
            nyata — pemain draft dibawa lengkap, bukan diganti pemain
            sintetis. Skuad draft tidak punya cadangan (hanya 11 pemain).
          </p>
        </article>
      ))}
    </div>
  );
}
