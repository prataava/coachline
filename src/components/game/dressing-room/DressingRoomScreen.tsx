// COACHLINE — Dressing Room (FM VIDEO REBUILD, Wave B2-G, layar 18).
//
// FM tidak punya layar bernama "Dressing Room" — layar ini dibangun dari
// gabungan Team Talks + Shouts + Dynamics + Team Meeting + Talk to Player
// (lihat REFERENCE-MAP.md §18). Sumber: TeamTalkModal.tsx +
// src/lib/coach/tweaks.ts (TEAM_TALKS / SHOUTS / recommendTeamTalk).
//
// BATASAN JUJUR — dibaca pemain di layar, bukan disembunyikan:
// - Team talk & shout di layar ini DICATAT di log ruang ganti
//   (localStorage coachline:game:dressing-room:log). Efek ke pertandingan
//   hanya berlaku bila team talk disampaikan lewat modal Team Talk di
//   matchday (pra-laga / jeda babak di match shell) — layar ini TIDAK
//   mengubah replay, TIDAK mengubah laga yang sedang berjalan, dan TIDAK
//   mengubah atribut/moral pemain di database.
// - Reaksi pemain yang ditampilkan setelah team talk adalah SIMULASI
//   deterministik (bukan data engine).
// - 5 shout pertama didukung engine live (efek 5 menit saat dipakai di
//   laga); 3 shout tambahan hanya dicatat di ruang ganti.
// - Hierarki (pemimpin / influencer) dihitung dari overall estimasi game,
//   bukan data dinamika resmi.
"use client";

import { useEffect, useMemo, useState } from "react";
import { getPlayersByClub } from "@/lib/data/loader";
import type { PlayerSummary } from "@/lib/data/types";
import { careerIdForGame, loadActiveGameCareer } from "@/lib/game/career-store";
import { loadMatchResultsForCareer } from "@/lib/play/match-store";
import {
  SHOUTS,
  TEAM_TALKS,
  recommendTeamTalk,
  type ShoutKind,
  type TeamTalkKind,
} from "@/lib/coach/tweaks";
import { ClubCrest } from "@/components/game/identity";
import { GameGauge, GameTabs } from "@/components/game/ui-kit";
import { PlayerSilhouette } from "@/components/game/identity";

const LOG_KEY = "coachline:game:dressing-room:log";
const SHOUT_COOLDOWN_KEY = "coachline:game:dressing-room:shouts";
/** Cooldown shout ala FM26: 10 menit per shout. */
const SHOUT_COOLDOWN_MS = 10 * 60 * 1000;

type Moment = "prematch" | "halftime" | "fulltime";
type Mood = "demanding" | "balanced" | "relaxed";

const MOMENTS: { id: Moment; label: string }[] = [
  { id: "prematch", label: "Pra-Laga" },
  { id: "halftime", label: "Jeda Babak" },
  { id: "fulltime", label: "Full-Time" },
];

const MOODS: { id: Mood; label: string; talk: TeamTalkKind; desc: string }[] = [
  {
    id: "demanding",
    label: "Demanding",
    talk: "demanding",
    desc: "Tuntut lebih — tekan tim untuk bekerja lebih keras.",
  },
  {
    id: "balanced",
    label: "Balanced",
    talk: "passionate",
    desc: "Seimbang — bakar semangat tanpa menekan berlebihan.",
  },
  {
    id: "relaxed",
    label: "Relaxed",
    talk: "calm",
    desc: "Santai — tenangkan tim, jaga emosi tetap stabil.",
  },
];

/** 3 shout tambahan ala FM26 (8 total) — hanya dicatat di ruang ganti. */
const ROOM_ONLY_SHOUTS: { kind: string; label: string; description: string }[] = [
  {
    kind: "praise-team",
    label: "Puji Tim",
    description: "Apresiasi kerja keras tim di ruang ganti.",
  },
  {
    kind: "encourage-young",
    label: "Semangati Pemain Muda",
    description: "Dorong pemain muda agar berani mengambil peran.",
  },
  {
    kind: "remind-discipline",
    label: "Ingatkan Disiplin",
    description: "Tegaskan disiplin posisi dan tanggung jawab.",
  },
];

const DYNAMICS_RESPONSES = [
  { id: "satisfied", label: "Puas", desc: "Sampaikan kepuasan atas sikap pemain." },
  { id: "encourage", label: "Semangati", desc: "Dorong pemain yang sedang turun." },
  { id: "praise", label: "Puji", desc: "Puji penampilan / sikap pemain." },
  { id: "criticise", label: "Tegur", desc: "Tegur sikap / penampilan pemain." },
] as const;

interface LogEntry {
  at: string;
  text: string;
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Warna crest deterministik dari nama klub (original, bukan crest nyata). */
function crestColors(name: string): { primary: string; secondary: string } {
  const hue = hashString(name) % 360;
  return { primary: `hsl(${hue} 55% 42%)`, secondary: "#ffffff" };
}

function loadLog(): LogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    const parsed = raw ? (JSON.parse(raw) as LogEntry[]) : [];
    return Array.isArray(parsed) ? parsed.slice(-20) : [];
  } catch {
    return [];
  }
}

function loadShoutTimes(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SHOUT_COOLDOWN_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export default function DressingRoomScreen() {
  const [career] = useState(() => {
    try {
      return loadActiveGameCareer();
    } catch {
      return null;
    }
  });
  const [squad, setSquad] = useState<PlayerSummary[]>([]);
  const [moment, setMoment] = useState<Moment>("prematch");
  const [mood, setMood] = useState<Mood>("balanced");
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerSummary | null>(null);
  /** D1: daftar "Bicara dengan Pemain" default 12 pertama + tombol lihat semua. */
  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>(() => loadLog());
  const [shoutTimes, setShoutTimes] = useState<Record<string, number>>(() => loadShoutTimes());
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!career?.clubId) return;
    let cancelled = false;
    getPlayersByClub(career.clubId)
      .then((players) => {
        if (!cancelled) setSquad([...players].sort((a, b) => b.overall - a.overall));
      })
      .catch(() => {
        if (!cancelled) setSquad([]);
      });
    return () => {
      cancelled = true;
    };
  }, [career?.clubId]);

  // Jam cooldown shout diperbarui tiap 30 detik.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const lastResult = useMemo(() => {
    if (!career) return null;
    try {
      // Scope karier (R3-mixing): HANYA hasil karier ini. Store
      // diurutkan descending (terbaru dulu), jadi [0] = laga TERBARU —
      // [length-1] adalah laga tertua (bug urutan sebelumnya). Bila
      // karier ini belum punya hasil, fallback null — JANGAN fallback
      // ke hasil global / karier lain.
      const results = loadMatchResultsForCareer(careerIdForGame(career));
      return results.length > 0 ? results[0] : null;
    } catch {
      return null;
    }
  }, [career]);

  const suggestedTalk = useMemo(() => {
    if (!lastResult) return "passionate" as TeamTalkKind;
    // lastResult sudah ter-scope ke karier ini, jadi tidak ada lagi
    // hasil karier lain yang masuk ke saran. Orientasi dari sisi tim
    // pengguna: bila klub karier adalah tim tandang pada laga terakhir,
    // skor dibalik sebelum masuk recommendTeamTalk.
    const userIsAway =
      !!career?.clubId &&
      (lastResult.awayClubId === career.clubId ||
        (lastResult.awayClubId === undefined &&
          lastResult.awayName === career.clubName));
    return userIsAway
      ? recommendTeamTalk(lastResult.score[1], lastResult.score[0])
      : recommendTeamTalk(lastResult.score[0], lastResult.score[1]);
  }, [lastResult, career]);

  const leaders = squad.slice(0, 3);
  const influencers = squad.slice(3, 8);
  const others = squad.slice(8);

  const moraleEvents = useMemo(() => {
    if (!career) return [];
    return career.inbox
      .filter((m) => m.category === "Pemain" || m.category === "Staf")
      .slice(0, 4);
  }, [career]);

  function appendLog(text: string) {
    const entry: LogEntry = { at: new Date().toISOString(), text };
    const next = [...log, entry].slice(-20);
    setLog(next);
    try {
      window.localStorage.setItem(LOG_KEY, JSON.stringify(next));
    } catch {
      // localStorage tidak tersedia: log hanya tampil di sesi ini.
    }
  }

  function deliverTalk() {
    const talk = TEAM_TALKS.find((t) => t.kind === MOODS.find((m) => m.id === mood)?.talk);
    const target = selectedPlayer ? selectedPlayer.name : "seluruh tim";
    const momentLabel = MOMENTS.find((m) => m.id === moment)?.label ?? moment;
    const reactions = [
      "Kapten mengangguk dan meneruskan pesanmu ke tim.",
      "Beberapa pemain saling bertukar pandang — pesanmu sampai.",
      "Ruang ganti hening sejenak, lalu terdengar tepuk tangan singkat.",
      "Pemain senior berdiri dan menyemangati rekan-rekannya.",
    ];
    const reaction =
      reactions[hashString(`${mood}|${moment}|${target}|${log.length}`) % reactions.length];
    setFeedback(
      `${talk?.label ?? mood} untuk ${target} (${momentLabel}) — dicatat di log ruang ganti. Reaksi (SIMULASI): ${reaction}`,
    );
    appendLog(
      `Team talk ${momentLabel} — ${talk?.label ?? mood} — kepada ${target}. Efek engine: ${talk?.engineEffect ?? "—"} (berlaku bila disampaikan lewat modal Team Talk di matchday).`,
    );
    setNotice("Team talk dicatat di log ruang ganti di bawah.");
  }

  function useShout(kind: string, label: string, engineBacked: boolean) {
    const last = shoutTimes[kind] ?? 0;
    if (now - last < SHOUT_COOLDOWN_MS) return;
    const next = { ...shoutTimes, [kind]: now };
    setShoutTimes(next);
    try {
      window.localStorage.setItem(SHOUT_COOLDOWN_KEY, JSON.stringify(next));
    } catch {
      // abaikan
    }
    appendLog(
      `Shout "${label}" — ${engineBacked ? "didukung engine live (efek 5 menit bila dipakai di laga)" : "hanya dicatat di ruang ganti (tidak ada efek engine)"}.`,
    );
    setNotice(`Shout "${label}" dicatat. Cooldown 10 menit sebelum bisa dipakai lagi.`);
    setFeedback(null);
  }

  function talkToPlayer(responseId: string, responseLabel: string) {
    if (!selectedPlayer) return;
    appendLog(
      `Talk to player — ${responseLabel} kepada ${selectedPlayer.name} (${selectedPlayer.detail}, OVR ${selectedPlayer.overall}). Respons Dynamics (FM27): ${responseLabel}.`,
    );
    setNotice(`Respons "${responseLabel}" kepada ${selectedPlayer.name} dicatat di log.`);
  }

  function shoutRemaining(kind: string): number {
    const last = shoutTimes[kind] ?? 0;
    const left = SHOUT_COOLDOWN_MS - (now - last);
    return left > 0 ? Math.ceil(left / 60_000) : 0;
  }

  if (!career) {
    return (
      <div className="cl-dr-root cl-anim-enter" data-testid="dressing-room-screen">
        <div className="cl-dr-shell">
          <p className="cl-dr-eyebrow">COACHLINE — Ruang Ganti</p>
          <h1 className="cl-dr-title">Ruang Ganti</h1>
          <p className="cl-dr-sub">
            Team talk, shouts, dinamika skuad, dan bicara dengan pemain — dari
            ruang ganti, sebelum dan sesudah laga.
          </p>
          <div className="cl-dr-empty">
            <p>
              <strong>Belum ada karier aktif.</strong>
            </p>
            <p>
              Ruang ganti mengikuti karier manajer yang sedang berjalan. Mulai
              New Game dulu — skuad, hierarki, dan pesan moral akan muncul di
              sini.
            </p>
            {/* <a> biasa (bukan Next Link): layar ini hidup di dalam shell
                game di URL "/" — Link ke URL yang sama tidak me-remount
                shell sehingga klik tidak terlihat hasilnya. */}
            <a href="/" className="cl-dr-cta">
              Buka Menu Utama →
            </a>
          </div>
        </div>
      </div>
    );
  }

  const colors = crestColors(career.clubName ?? "COACHLINE");
  const suggestedLabel =
    TEAM_TALKS.find((t) => t.kind === suggestedTalk)?.label ?? suggestedTalk;

  return (
    <div className="cl-dr-root cl-anim-enter" data-testid="dressing-room-screen">
      <div className="cl-dr-shell">
        <header className="cl-dr-head">
          <ClubCrest
            name={career.clubName ?? "COACHLINE"}
            primary={colors.primary}
            secondary={colors.secondary}
            size={56}
            testId="dressing-room-crest"
          />
          <div className="cl-dr-head-text">
            <p className="cl-dr-eyebrow">COACHLINE — Ruang Ganti</p>
            <h1 className="cl-dr-title">
              Ruang Ganti · {career.clubName ?? "Tanpa Klub"}
            </h1>
            <p className="cl-dr-sub">
              {career.manager.name} · Musim {career.season} ·{" "}
              {career.matchesPlayed} laga dimainkan ·{" "}
              {lastResult
                ? `Laga terakhir: ${lastResult.homeName} ${lastResult.score[0]}–${lastResult.score[1]} ${lastResult.awayName}`
                : "Belum ada laga tercatat"}
            </p>
          </div>
          <div className="cl-dr-morale">
            <GameGauge
              label="Moral Skuad"
              value={career.squadMorale}
              showValue
              testId="dressing-room-morale"
            />
          </div>
        </header>

        <div className="cl-dr-limit" role="note">
          <strong>Batasan jujur:</strong> team talk &amp; shout di layar ini
          dicatat di log ruang ganti — efek ke pertandingan hanya berlaku bila
          disampaikan lewat Team Talk di matchday (modal pra-laga / jeda babak
          di match shell). Layar ini tidak mengubah replay, tidak mengubah laga
          yang sedang berjalan, dan tidak mengubah atribut pemain. Reaksi
          pemain di bawah ini SIMULASI, bukan data engine.
        </div>

        {notice && (
          <p className="cl-dr-notice" role="status" data-testid="dressing-room-notice">
            {notice}
          </p>
        )}

        <div className="cl-dr-grid">
          {/* Kolom kiri: pemain + hierarki + event moral */}
          <section className="cl-dr-panel cl-glass" aria-label="Skuad dan dinamika">
            <h2>Dinamika Skuad</h2>
            <p className="cl-dr-hint">
              Hierarki dihitung dari overall (estimasi game) — bukan data
              dinamika resmi. Klik pemain untuk bicara dengannya.
            </p>

            <div className="cl-dr-pyramid" data-testid="dressing-room-hierarchy">
              <div className="cl-dr-pyramid-row">
                <span className="cl-dr-pyramid-label">Manajer</span>
                <span className="cl-dr-pyramid-name">{career.manager.name}</span>
              </div>
              <div className="cl-dr-pyramid-row">
                <span className="cl-dr-pyramid-label">Pemimpin Tim</span>
                <span className="cl-dr-pyramid-name">
                  {leaders.length > 0 ? leaders.map((p) => p.name).join(" · ") : "—"}
                </span>
              </div>
              <div className="cl-dr-pyramid-row">
                <span className="cl-dr-pyramid-label">Influencer</span>
                <span className="cl-dr-pyramid-name">
                  {influencers.length > 0 ? influencers.map((p) => p.name).join(" · ") : "—"}
                </span>
              </div>
              <div className="cl-dr-pyramid-row">
                <span className="cl-dr-pyramid-label">Pemain Lain</span>
                <span className="cl-dr-pyramid-name">
                  {others.length > 0 ? `${others.length} pemain` : "—"}
                </span>
              </div>
            </div>

            <h3 className="cl-dr-subhead">Bicara dengan Pemain</h3>
            {squad.length === 0 ? (
              <p className="cl-dr-hint">Skuad belum termuat — periksa database klub.</p>
            ) : (
              <ul className="cl-dr-players">
                {(showAllPlayers ? squad : squad.slice(0, 12)).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="cl-dr-player"
                      data-selected={selectedPlayer?.id === p.id}
                      data-testid={`dressing-room-player-${p.id}`}
                      onClick={() => {
                        setSelectedPlayer(p);
                        setFeedback(null);
                      }}
                    >
                      <PlayerSilhouette
                        name={p.name}
                        number={undefined}
                        position={p.detail}
                        primary={colors.primary}
                        secondary={colors.secondary}
                        size={64}
                      />
                      <span className="cl-dr-player-name">{p.name}</span>
                      <span className="cl-dr-player-meta">
                        {p.detail} · OVR {p.overall}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {squad.length > 12 && (
              <button
                type="button"
                className="cl-dr-response"
                data-testid="dressing-room-show-all"
                onClick={() => setShowAllPlayers((v) => !v)}
              >
                {showAllPlayers
                  ? "Tampilkan lebih sedikit"
                  : `Tampilkan semua pemain (${squad.length})`}
              </button>
            )}

            {selectedPlayer && (
              <div className="cl-dr-talk-player" data-testid="dressing-room-talk-player">
                <p>
                  <strong>{selectedPlayer.name}</strong> · {selectedPlayer.detail} ·
                  OVR {selectedPlayer.overall}
                </p>
                <div className="cl-dr-responses">
                  {DYNAMICS_RESPONSES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="cl-dr-response"
                      data-testid={`dressing-room-response-${r.id}`}
                      title={r.desc}
                      onClick={() => talkToPlayer(r.id, r.label)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <p className="cl-dr-hint">
                  4 respons Dynamics ala FM27 — dicatat di log. Team talk di
                  panel kanan juga bisa ditujukan ke pemain ini.
                </p>
              </div>
            )}

            <h3 className="cl-dr-subhead">Event Moral (dari Inbox)</h3>
            {moraleEvents.length === 0 ? (
              <p className="cl-dr-hint">
                Belum ada pesan pemain / staf di inbox karier — event moral
                (konflik ruang ganti, pemain protes, paceklik gol) akan muncul
                di sini saat inbox menerimanya.
              </p>
            ) : (
              <ul className="cl-dr-events">
                {moraleEvents.map((m) => (
                  <li key={m.id}>
                    <strong>{m.title}</strong>
                    <span>
                      {m.date} · {m.category} · {m.source === "real" ? "Data karier" : "SIMULASI"}
                    </span>
                    <p>{m.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Kolom tengah: team talk */}
          <section className="cl-dr-panel cl-glass" aria-label="Team talk">
            <h2>Team Talk</h2>
            <GameTabs
              tabs={MOMENTS.map((m) => ({ id: m.id, label: m.label }))}
              active={moment}
              onChange={(id) => setMoment(id as Moment)}
              testId="dressing-room-moment"
            />
            <p className="cl-dr-hint" style={{ marginTop: 10 }}>
              Saran asisten (dari skor laga terakhir):{" "}
              <strong>{suggestedLabel}</strong>
              {lastResult
                ? ` — ${lastResult.homeName} ${lastResult.score[0]}–${lastResult.score[1]} ${lastResult.awayName}.`
                : " — belum ada laga tercatat, saran default."}
            </p>
            <div className="cl-dr-moods">
              {MOODS.map((m) => {
                const talk = TEAM_TALKS.find((t) => t.kind === m.talk);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className="cl-dr-mood"
                    data-selected={mood === m.id}
                    data-testid={`dressing-room-mood-${m.id}`}
                    onClick={() => setMood(m.id)}
                  >
                    <span className="cl-dr-mood-label">{m.label}</span>
                    <span className="cl-dr-mood-desc">{m.desc}</span>
                    <span className="cl-dr-mood-effect">
                      Efek engine (di matchday): {talk?.engineEffect ?? "—"}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="cl-dr-cta"
              data-testid="dressing-room-deliver-talk"
              onClick={deliverTalk}
            >
              Sampaikan ke {selectedPlayer ? selectedPlayer.name : "Tim"} →
            </button>
            {feedback && (
              <p className="cl-dr-feedback" role="status" data-testid="dressing-room-feedback">
                {feedback}
              </p>
            )}
            <p className="cl-dr-hint">
              Team talk pra-laga &amp; jeda babak yang berpengaruh ke laga
              tetap disampaikan lewat modal Team Talk di match shell — pesan
              yang dicatat di sini bisa kamu ulangi di sana.
            </p>

            <h3 className="cl-dr-subhead">Log Ruang Ganti</h3>
            {log.length === 0 ? (
              <p className="cl-dr-hint">
                Belum ada team talk / shout yang dicatat di sesi ini.
              </p>
            ) : (
              <ul className="cl-dr-log">
                {[...log].reverse().map((e, i) => (
                  <li key={`${e.at}-${i}`}>
                    <time>{new Date(e.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</time>
                    <span>{e.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Kolom kanan: shouts */}
          <section className="cl-dr-panel cl-glass" aria-label="Shouts">
            <h2>Shouts</h2>
            <p className="cl-dr-hint">
              8 shout ala FM26 — cooldown 10 menit per shout. 5 pertama
              didukung engine live (efek 5 menit saat dipakai di laga); 3
              terakhir hanya dicatat di ruang ganti.
            </p>
            <div className="cl-dr-shouts">
              {SHOUTS.map((s) => {
                const left = shoutRemaining(s.kind as string);
                return (
                  <button
                    key={s.kind}
                    type="button"
                    className="cl-dr-shout"
                    disabled={left > 0}
                    data-testid={`dressing-room-shout-${s.kind as ShoutKind}`}
                    onClick={() => useShout(s.kind, s.label, true)}
                  >
                    <span className="cl-dr-shout-label">{s.label}</span>
                    <span className="cl-dr-shout-desc">{s.description}</span>
                    <span className="cl-dr-shout-effect">
                      {left > 0
                        ? `Cooldown: tersedia dalam ${left} mnt`
                        : `Engine live: ${s.effect}`}
                    </span>
                  </button>
                );
              })}
              {ROOM_ONLY_SHOUTS.map((s) => {
                const left = shoutRemaining(s.kind);
                return (
                  <button
                    key={s.kind}
                    type="button"
                    className="cl-dr-shout cl-dr-shout--room"
                    disabled={left > 0}
                    data-testid={`dressing-room-shout-${s.kind}`}
                    onClick={() => useShout(s.kind, s.label, false)}
                  >
                    <span className="cl-dr-shout-label">{s.label}</span>
                    <span className="cl-dr-shout-desc">{s.description}</span>
                    <span className="cl-dr-shout-effect">
                      {left > 0
                        ? `Cooldown: tersedia dalam ${left} mnt`
                        : "Hanya dicatat di ruang ganti"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
