// COACHLINE Phase 3 — Player Creator (5 langkah, game-first).
// Langkah: 1 Identitas → 2 Posisi & Akademi → 3 Penampilan 3D →
// 4 Klub & Kontrak → 5 Ringkasan & Mulai. Klub dari data nyata
// (250 klub / 13 liga). Avatar 3D memakai ulang CoachAvatar
// (prosedural, bukan foto asli, bukan kartun).
"use client";

import { useEffect, useMemo, useState } from "react";
import CoachAvatar, {
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
} from "@/components/CoachAvatar";
import { getClubs, getLeagues } from "@/lib/data/loader";
import type { Club, League, PositionCode } from "@/lib/data/types";
import {
  ACADEMY_META,
  COUNTRIES,
  POSITION_DETAILS,
  POSITION_LABELS,
  defaultDraft,
  validateDraft,
  type AcademyId,
  type PlayerCareerDraft,
  type PreferredFoot,
} from "@/lib/game/player-career-store";

const STEPS = [
  "Identitas",
  "Posisi & Akademi",
  "Penampilan 3D",
  "Klub & Kontrak",
  "Ringkasan",
] as const;

const FEET: PreferredFoot[] = ["Kanan", "Kiri", "Dua Kaki"];
const BUILDS = ["Kurus", "Rata-rata", "Atletis", "Besar"] as const;

interface PlayerCreatorProps {
  onStart: (draft: PlayerCareerDraft, slot: number) => void;
  existingSlots: { slot: number; label: string }[];
  onLoadSlot: (slot: number) => void;
}

export default function PlayerCreator({
  onStart,
  existingSlots,
  onLoadSlot,
}: PlayerCreatorProps) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<PlayerCareerDraft>(defaultDraft());
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  /** P1: gagal muat liga/klub tidak lagi diam-diam jadi [] + "Memuat liga…" selamanya. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [slot, setSlot] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    (async () => {
      try {
        const [ls, cs] = await Promise.all([getLeagues(), getClubs()]);
        if (!cancelled) {
          setLeagues(ls);
          setClubs(cs);
        }
      } catch {
        if (!cancelled) {
          setLeagues([]);
          setClubs([]);
          setLoadError("Data liga & klub gagal dimuat. Periksa koneksi lalu coba lagi.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  const patch = (p: Partial<PlayerCareerDraft>) =>
    setDraft((d) => ({ ...d, ...p }));

  const leagueClubs = useMemo(
    () =>
      draft.leagueId
        ? clubs.filter((c) => c.leagueId === draft.leagueId)
        : [],
    [clubs, draft.leagueId],
  );

  const errors = validateDraft(draft);
  const stepErrors = errors.filter((e) => e.step === step);
  const canNext = stepErrors.length === 0;

  const next = () => {
    if (!canNext) {
      setError(stepErrors[0]?.message ?? "Lengkapi langkah ini dulu.");
      return;
    }
    setError(null);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const start = () => {
    const all = validateDraft(draft);
    if (all.length > 0) {
      setError(all[0].message);
      setStep(all[0].step);
      return;
    }
    onStart(draft, slot);
  };

  const selectedClub = clubs.find((c) => c.id === draft.clubId);
  const selectedLeague = leagues.find((l) => l.id === draft.leagueId);

  return (
    <div className="cl-pc-shell cl-anim-enter">
      <div className="cl-pc-topbar">
        <div>
          <h1 className="cl-pc-title">Player Career — Buat Pemain</h1>
          <p className="cl-pc-sub">
            Jalani karier sebagai pemain: akademi, kontrak, latihan,
            persaingan posisi, transfer, dan cedera. Atribut adalah estimasi
            game — bukan data resmi.
          </p>
        </div>
      </div>

      {existingSlots.length > 0 && (
        <section className="cl-pc-card cl-glass">
          <h2>Lanjutkan Karier Tersimpan</h2>
          <p className="cl-pc-muted">
            Kamu sudah punya karier pemain tersimpan di perangkat ini.
          </p>
          <div className="cl-pc-choices" style={{ marginTop: 10 }}>
            {existingSlots.map((s) => (
              <button
                key={s.slot}
                type="button"
                className="cl-pc-choice"
                data-testid={`pc-load-slot-${s.slot}`}
                onClick={() => onLoadSlot(s.slot)}
              >
                Slot {s.slot} — {s.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Breadcrumb ala FM26 (V10): Appearance > Biography > … */}
      <nav className="cl-pc-breadcrumb" aria-label="Langkah creator">
        {["Biografi", "Posisi", "Penampilan", "Klub", "Ringkasan"].map((label, i) => (
          <span key={label} data-active={i === step}>
            {label}
            {i < STEPS.length - 1 ? <span aria-hidden> &gt; </span> : null}
          </span>
        ))}
      </nav>

      <div className="cl-pc-steps" role="tablist" aria-label="Langkah creator">
        {STEPS.map((label, i) => (
          <span
            key={label}
            className="cl-pc-step"
            data-active={i === step}
            data-testid={`pc-step-${i}`}
          >
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {error && <div className="cl-pc-error" role="alert">{error}</div>}

      {step === 0 && (
        <section className="cl-pc-card cl-glass">
          <h2>Siapa kamu di lapangan?</h2>
          <div className="cl-pc-grid">
            <div className="cl-pc-field">
              <label htmlFor="pc-name">Nama pemain</label>
              <input
                id="pc-name"
                data-testid="pc-name"
                value={draft.name ?? ""}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="cth. Rizky Pratama"
                maxLength={40}
              />
            </div>
            <div className="cl-pc-field">
              <label htmlFor="pc-age">Umur (16–35 tahun)</label>
              <input
                id="pc-age"
                data-testid="pc-age"
                type="number"
                min={16}
                max={35}
                value={draft.age ?? 17}
                onChange={(e) => patch({ age: Number(e.target.value) })}
              />
            </div>
            <div className="cl-pc-field">
              <label htmlFor="pc-height">Tinggi (cm)</label>
              <input
                id="pc-height"
                data-testid="pc-height"
                type="number"
                min={150}
                max={210}
                value={draft.heightCm ?? 180}
                onChange={(e) => patch({ heightCm: Number(e.target.value) })}
              />
            </div>
            <div className="cl-pc-field">
              <label htmlFor="pc-weight">Berat (kg)</label>
              <input
                id="pc-weight"
                data-testid="pc-weight"
                type="number"
                min={45}
                max={110}
                value={draft.weightKg ?? 72}
                onChange={(e) => patch({ weightKg: Number(e.target.value) })}
              />
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="cl-pc-field">
              <label>Negara asal</label>
              <div className="cl-pc-choices">
                {COUNTRIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.nationality === c}
                    data-testid={`pc-nation-${c}`}
                    onClick={() => patch({ nationality: c })}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="cl-pc-field">
              <label>Kaki dominan</label>
              <div className="cl-pc-choices">
                {FEET.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.preferredFoot === f}
                    data-testid={`pc-foot-${f}`}
                    onClick={() => patch({ preferredFoot: f })}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="cl-pc-card cl-glass">
          <h2>Posisi & akademi awal</h2>
          <p className="cl-pc-muted">
            Posisi menentukan profil atribut awalmu (estimasi game). Akademi
            memengaruhi kecepatan perkembangan dan potential.
          </p>
          <div className="cl-pc-field" style={{ marginTop: 12 }}>
            <label>Posisi</label>
            <div className="cl-pc-choices">
              {(Object.keys(POSITION_LABELS) as PositionCode[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={draft.position === p}
                  data-testid={`pc-position-${p}`}
                  onClick={() =>
                    patch({
                      position: p,
                      detail: POSITION_DETAILS[p][0],
                    })
                  }
                >
                  {POSITION_LABELS[p]} ({p})
                </button>
              ))}
            </div>
          </div>
          <div className="cl-pc-field" style={{ marginTop: 14 }}>
            <label>Detail posisi</label>
            <div className="cl-pc-choices">
              {draft.position &&
                POSITION_DETAILS[draft.position].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.detail === d}
                    data-testid={`pc-detail-${d}`}
                    onClick={() => patch({ detail: d })}
                  >
                    {d}
                  </button>
                ))}
            </div>
          </div>
          <div className="cl-pc-field" style={{ marginTop: 14 }}>
            <label>Akademi awal</label>
            <div className="cl-pc-choices">
              {(Object.keys(ACADEMY_META) as AcademyId[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={draft.academy === a}
                  data-testid={`pc-academy-${a}`}
                  onClick={() => patch({ academy: a })}
                >
                  {ACADEMY_META[a].label}
                  <small>{ACADEMY_META[a].desc}</small>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="cl-pc-card cl-glass">
          <h2>Penampilan 3D</h2>
          <p className="cl-pc-muted">
            Karakter 3D prosedural (bukan foto asli, bukan kartun).
            Seret avatar untuk memutar.
          </p>
          <div className="cl-pc-creator-split">
          <div className="cl-pc-avatar-col">
            <CoachAvatar
              key={`${draft.skinTone}-${draft.hairStyle}-${draft.hairColor}-${draft.heightCm}-${draft.build}`}
              manager={{
                skinTone: draft.skinTone ?? "#c98f5f",
                hairStyle: draft.hairStyle ?? "Pendek",
                hairColor: draft.hairColor ?? "#171412",
                outfit: "training",
                heightCm: draft.heightCm ?? 180,
                build: draft.build ?? "Atletis",
              }}
            />
          </div>
          <div className="cl-pc-grid" style={{ marginTop: 14 }}>
            <div className="cl-pc-field">
              <label>Warna kulit</label>
              <div className="cl-pc-choices">
                {SKIN_TONES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.skinTone === s.value}
                    data-testid={`pc-skin-${s.label}`}
                    onClick={() => patch({ skinTone: s.value })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cl-pc-field">
              <label>Gaya rambut</label>
              <div className="cl-pc-choices">
                {HAIR_STYLES.map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.hairStyle === h}
                    data-testid={`pc-hair-${h}`}
                    onClick={() => patch({ hairStyle: h })}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
            <div className="cl-pc-field">
              <label>Warna rambut</label>
              <div className="cl-pc-choices">
                {HAIR_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.hairColor === c.value}
                    data-testid={`pc-haircolor-${c.label}`}
                    onClick={() => patch({ hairColor: c.value })}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cl-pc-field">
              <label>Postur tubuh</label>
              <div className="cl-pc-choices">
                {BUILDS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.build === b}
                    data-testid={`pc-build-${b}`}
                    onClick={() => patch({ build: b })}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="cl-pc-card cl-glass">
          <h2>Klub, agen & kontrak awal</h2>
          <p className="cl-pc-muted">
            Pilih liga lalu klub dari database nyata musim 2026/27 (250 klub,
            13 liga). Gaji awal dihitung dari overall + reputasi klub
            (estimasi game).
          </p>
          <div className="cl-pc-club-split">
          <div className="cl-pc-field" style={{ marginTop: 12 }}>
            <label>Liga</label>
            <div className="cl-pc-choices">
              {loadError ? (
                <div>
                  <span className="cl-pc-muted" role="alert">{loadError}</span>
                  <button
                    type="button"
                    className="cl-pc-btn"
                    data-testid="pc-retry-leagues"
                    style={{ marginLeft: 8 }}
                    onClick={() => setLoadAttempt((n) => n + 1)}
                  >
                    Coba lagi
                  </button>
                </div>
              ) : (
                leagues.length === 0 && (
                  <span className="cl-pc-muted">Memuat liga…</span>
                )
              )}
              {leagues.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={draft.leagueId === l.id}
                  data-testid={`pc-league-${l.id}`}
                  onClick={() =>
                    patch({ leagueId: l.id, leagueName: l.name, clubId: undefined, clubName: undefined })
                  }
                >
                  {l.name}
                  <small>{l.country} · {l.season}</small>
                </button>
              ))}
            </div>
          </div>
          {draft.leagueId && (
            <div className="cl-pc-field" style={{ marginTop: 14 }}>
              <label>Klub ({leagueClubs.length} klub)</label>
              <div className="cl-pc-choices">
                {leagueClubs.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="cl-pc-choice"
                    data-selected={draft.clubId === c.id}
                    data-testid={`pc-club-${c.id}`}
                    onClick={() => patch({ clubId: c.id, clubName: c.name })}
                  >
                    {c.name}
                    <small>Reputasi {c.reputation} · {c.stadium || "Stadion klub"}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>
          <div className="cl-pc-grid" style={{ marginTop: 14 }}>
            <div className="cl-pc-field">
              <label htmlFor="pc-agent">Agen (boleh dikosongkan)</label>
              <input
                id="pc-agent"
                data-testid="pc-agent"
                value={draft.agentName ?? ""}
                onChange={(e) => patch({ agentName: e.target.value })}
                placeholder="Nama agenmu"
                maxLength={40}
              />
            </div>
            <div className="cl-pc-field">
              <label htmlFor="pc-years">Durasi kontrak awal (tahun)</label>
              <input
                id="pc-years"
                data-testid="pc-years"
                type="number"
                min={1}
                max={5}
                value={draft.contractYears ?? 3}
                onChange={(e) => patch({ contractYears: Number(e.target.value) })}
              />
            </div>
            <div className="cl-pc-field">
              <label htmlFor="pc-number">Nomor punggung (opsional)</label>
              <input
                id="pc-number"
                data-testid="pc-number"
                type="number"
                min={1}
                max={99}
                value={draft.shirtNumber ?? ""}
                onChange={(e) =>
                  patch({ shirtNumber: e.target.value ? Number(e.target.value) : null })
                }
              />
            </div>
          </div>
          {selectedClub && (
            <p className="cl-pc-muted" style={{ marginTop: 12 }}>
              Stadion: {selectedClub.stadium || "—"} · Fasilitas latihan{" "}
              {selectedClub.facilities}/100 (game) · Keuangan klub{" "}
              {selectedClub.finances}/100 (game).
            </p>
          )}
        </section>
      )}

      {step === 4 && (
        <section className="cl-pc-card cl-glass">
          <h2>Ringkasan pemain</h2>
          <table className="cl-pc-table">
            <tbody>
              <tr><th>Nama</th><td>{draft.name}</td></tr>
              <tr><th>Umur / Fisik</th><td>{draft.age} th · {draft.heightCm} cm · {draft.weightKg} kg · kaki {draft.preferredFoot}</td></tr>
              <tr><th>Negara</th><td>{draft.nationality}</td></tr>
              <tr><th>Posisi</th><td>{draft.position} — {draft.detail}</td></tr>
              <tr><th>Akademi</th><td>{draft.academy ? ACADEMY_META[draft.academy].label : "—"}</td></tr>
              <tr><th>Klub</th><td>{draft.clubName ?? "—"} ({selectedLeague?.name ?? "—"})</td></tr>
              <tr><th>Agen</th><td>{draft.agentName?.trim() || "Tanpa Agen"}</td></tr>
              <tr><th>Kontrak</th><td>{draft.contractYears} tahun{ draft.shirtNumber ? ` · No. ${draft.shirtNumber}` : ""}</td></tr>
            </tbody>
          </table>
          <p className="cl-pc-small" style={{ marginTop: 10 }}>
            Atribut awal dihitung saat karier dibuat (profil posisi + umur +
            akademi, deterministik dari nama + posisi) dan ditampilkan sebagai
            estimasi game di hub. Save tersimpan di perangkat ini — save lama
            tidak tersentuh.
          </p>
          <div className="cl-pc-field" style={{ marginTop: 12 }}>
            <label>Slot save</label>
            <div className="cl-pc-choices">
              {[1, 2, 3].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={slot === s}
                  data-testid={`pc-slot-${s}`}
                  onClick={() => setSlot(s)}
                >
                  Slot {s}
                  {existingSlots.some((x) => x.slot === s) && (
                    <small>Terisi — akan ditimpa</small>
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="cl-pc-actions">
        {step > 0 && (
          <button
            type="button"
            className="cl-pc-btn"
            data-testid="pc-back"
            onClick={() => {
              setError(null);
              setStep((s) => Math.max(0, s - 1));
            }}
          >
            ← Kembali
          </button>
        )}
        {step < STEPS.length - 1 && (
          <button
            type="button"
            className="cl-pc-btn"
            data-primary="true"
            data-testid="pc-next"
            disabled={!canNext}
            title={!canNext ? (stepErrors[0]?.message ?? "Lengkapi langkah ini dulu.") : undefined}
            onClick={next}
          >
            Lanjut →
          </button>
        )}
        {step === STEPS.length - 1 && (
          <button
            type="button"
            className="cl-pc-btn"
            data-primary="true"
            data-testid="pc-start"
            onClick={start}
          >
            Mulai Karier Pemain
          </button>
        )}
      </div>
      {step < STEPS.length - 1 && !canNext && stepErrors[0] && (
        <p className="cl-pc-small" role="status" style={{ marginTop: 10 }}>
          Lengkapi langkah ini dulu: {stepErrors[0].message}
        </p>
      )}
    </div>
  );
}
