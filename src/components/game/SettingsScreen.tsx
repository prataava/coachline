// COACHLINE — SettingsScreen (FM VIDEO REBUILD, Wave B2-G, layar 17).
// Settings sebagai layar game: kategori di kiri, opsi di kanan (landscape).
// Perilaku lama dipertahankan: suara, 5 mode grafis, kepadatan UI.
// Tambahan (preferensi tersimpan di perangkat ini, bukan klaim palsu):
// bahasa (UI saat ini Bahasa Indonesia), mata uang tampilan, autosave
// mingguan, Match Settings, dan aksesibilitas terpisah — semuanya disimpan
// di localStorage dan JUJUR dilabeli "disimpan, belum berpengaruh" karena
// tidak ada pembaca key-nya di seluruh src: memilihnya tidak mengubah game.
// Satu pengecualian yang benar-benar bekerja: tombol "Suara mati"
// aksesibilitas langsung mematikan/menghidupkan suara (dua arah).
"use client";

import { useEffect, useState } from "react";
import {
  type GameGraphicsSettings,
  type UiDensity,
} from "@/lib/game/graphics-settings";
import { GameSelect, GameToggle } from "@/components/game/ui-kit";
import { gameSound } from "./sound-shim";
import "./settings.css";

const GRAPHICS_MODES = ["auto", "low", "medium", "high", "ultra"] as const;
const DENSITIES: UiDensity[] = ["compact", "standard", "expanded"];

type Category =
  | "suara"
  | "bahasa"
  | "grafis"
  | "tampilan"
  | "laga"
  | "aksesibilitas"
  | "penyimpanan";

const CATEGORIES: { id: Category; label: string; desc: string }[] = [
  { id: "suara", label: "Suara", desc: "Efek suara & musik menu" },
  { id: "bahasa", label: "Bahasa & Mata Uang", desc: "Bahasa UI, mata uang tampilan" },
  { id: "grafis", label: "Grafis", desc: "Kualitas render & stadion 3D" },
  { id: "tampilan", label: "Tampilan", desc: "Kepadatan UI & skala teks" },
  { id: "laga", label: "Pengaturan Laga", desc: "Kamera, replay, kecepatan" },
  { id: "aksesibilitas", label: "Aksesibilitas", desc: "Buta warna, teks berkedip, haptik" },
  { id: "penyimpanan", label: "Penyimpanan", desc: "Autosave & slot save" },
];

const GRAPHICS_CARDS: {
  mode: (typeof GRAPHICS_MODES)[number];
  label: string;
  desc: string;
}[] = [
  { mode: "auto", label: "Auto", desc: "Perangkat memilih kualitas terbaik yang lancar." },
  { mode: "low", label: "Rendah", desc: "Paling ringan — perangkat lama & layar kecil." },
  { mode: "medium", label: "Sedang", desc: "Seimbang antara tampilan dan kelancaran." },
  { mode: "high", label: "Tinggi", desc: "Detail stadion & penonton lebih hidup." },
  { mode: "ultra", label: "Ultra", desc: "Kualitas maksimal — butuh perangkat kuat." },
];

const LANG_KEY = "coachline:game:language";
const CURRENCY_KEY = "coachline:game:currency";
const MATCH_KEY = "coachline:game:match-settings";
const A11Y_KEY = "coachline:game:accessibility";
const AUTOSAVE_KEY = "coachline:game:autosave";

/** Label jujur untuk preferensi yang hanya tersimpan tanpa pembaca di
 *  seluruh src: memilihnya tidak mengubah game apa pun. Dipakai di
 *  Bahasa, Mata uang, Pengaturan Laga, Aksesibilitas, dan Autosave. */
function StoredBadge() {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        borderRadius: 999,
        border: "1px solid rgba(245, 158, 11, 0.4)",
        background: "rgba(245, 158, 11, 0.1)",
        color: "#fcd34d",
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.02em",
        padding: "2px 8px",
        marginLeft: 8,
        verticalAlign: "middle",
        whiteSpace: "nowrap",
      }}
    >
      Disimpan, belum berpengaruh
    </span>
  );
}

function readPref(key: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function readJsonPref<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage tidak tersedia: preferensi hanya berlaku sesi ini.
  }
}

function writeJsonPref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // abaikan
  }
}

interface MatchPrefs {
  camera: string;
  highlightSpeed: string;
  showReplays: boolean;
  goalReplays: boolean;
}

interface A11yPrefs {
  colorBlind: boolean;
  flashingTextOff: boolean;
  soundsOff: boolean;
  hapticsUi: boolean;
  hapticsMatch: boolean;
}

export default function SettingsScreen({
  gfx,
  onGfxChange,
}: {
  gfx: GameGraphicsSettings;
  onGfxChange: (next: GameGraphicsSettings) => void;
}) {
  const [category, setCategory] = useState<Category>("grafis");
  const [soundOn, setSoundOn] = useState(true);
  const [savedNote, setSavedNote] = useState(false);
  const [language, setLanguage] = useState("id");
  const [currency, setCurrency] = useState("IDR");
  const [matchPrefs, setMatchPrefs] = useState<MatchPrefs>({
    camera: "broadcast",
    highlightSpeed: "2x",
    showReplays: true,
    goalReplays: true,
  });
  const [a11y, setA11y] = useState<A11yPrefs>({
    colorBlind: false,
    flashingTextOff: true,
    soundsOff: false,
    hapticsUi: true,
    hapticsMatch: true,
  });
  const [autosave, setAutosave] = useState(true);

  useEffect(() => {
    setSoundOn(gameSound.isEnabled());
    setLanguage(readPref(LANG_KEY, "id"));
    setCurrency(readPref(CURRENCY_KEY, "IDR"));
    setMatchPrefs((p) =>
      readJsonPref<MatchPrefs>(MATCH_KEY, p),
    );
    setA11y((p) => readJsonPref<A11yPrefs>(A11Y_KEY, p));
    setAutosave(readPref(AUTOSAVE_KEY, "on") !== "off");
  }, []);

  const update = (patch: Partial<GameGraphicsSettings>) => {
    onGfxChange({ ...gfx, ...patch });
    setSavedNote(true);
  };

  const setMatch = (patch: Partial<MatchPrefs>) => {
    setMatchPrefs((p) => {
      const next = { ...p, ...patch };
      writeJsonPref(MATCH_KEY, next);
      return next;
    });
    setSavedNote(true);
  };

  const setA11yPref = (patch: Partial<A11yPrefs>) => {
    setA11y((p) => {
      const next = { ...p, ...patch };
      writeJsonPref(A11Y_KEY, next);
      return next;
    });
    setSavedNote(true);
  };

  return (
    <div className="cl-settings-root" data-testid="settings-screen">
      <div className="cl-settings-shell">
        <p className="cl-settings-eyebrow">COACHLINE</p>
        <h1 className="cl-settings-title">Pengaturan</h1>
        <p className="cl-settings-sub">
          Pengaturan tersimpan di perangkat ini. Suara, grafis, dan tampilan
          langsung berlaku; yang berlabel &ldquo;disimpan, belum
          berpengaruh&rdquo; baru tersimpan dan belum mengubah game.
          {savedNote ? " — tersimpan." : ""}
        </p>

        <div className="cl-settings-layout">
          <nav className="cl-settings-cats" aria-label="Kategori pengaturan">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className="cl-settings-cat"
                data-active={category === c.id}
                data-testid={`settings-category-${c.id}`}
                onClick={() => setCategory(c.id)}
              >
                <span className="cl-settings-cat-label">{c.label}</span>
                <span className="cl-settings-cat-desc">{c.desc}</span>
              </button>
            ))}
          </nav>

          <div className="cl-settings-panel">
            {category === "suara" && (
              <section aria-label="Suara">
                <h2>Suara</h2>
                <div className="cl-settings-row">
                  <span>Sound effect</span>
                  <GameToggle
                    checked={soundOn}
                    testId="sound-toggle"
                    onChange={(next) => {
                      gameSound.setEnabled(next);
                      setSoundOn(next);
                      if (next) gameSound.playClick();
                    }}
                  />
                </div>
                <p className="cl-settings-note">
                  Efek suara menu dan konfirmasi. Suara laga diatur terpisah
                  di Pengaturan Laga.
                </p>
              </section>
            )}

            {category === "bahasa" && (
              <section aria-label="Bahasa dan mata uang">
                <h2>Bahasa &amp; Mata Uang</h2>
                <div className="cl-settings-row">
                  <span>
                    Bahasa antarmuka
                    <StoredBadge />
                  </span>
                  <GameSelect
                    label="Bahasa"
                    value={language}
                    testId="settings-language"
                    options={[
                      { value: "id", label: "Bahasa Indonesia" },
                      { value: "en", label: "English" },
                    ]}
                    onChange={(v) => {
                      setLanguage(v);
                      writePref(LANG_KEY, v);
                      setSavedNote(true);
                    }}
                  />
                </div>
                <p className="cl-settings-note">
                  <strong>Disimpan, belum berpengaruh:</strong> UI COACHLINE
                  saat ini berbahasa Indonesia. Pilihan bahasa tersimpan untuk
                  pembaruan bahasa mendatang — memilih English belum mengubah
                  teks yang sudah ada.
                </p>
                <div className="cl-settings-row">
                  <span>
                    Mata uang tampilan
                    <StoredBadge />
                  </span>
                  <GameSelect
                    label="Mata uang"
                    value={currency}
                    testId="settings-currency"
                    options={[
                      { value: "IDR", label: "Rupiah (Rp)" },
                      { value: "EUR", label: "Euro (€)" },
                      { value: "USD", label: "Dolar AS ($)" },
                      { value: "GBP", label: "Pound (£)" },
                    ]}
                    onChange={(v) => {
                      setCurrency(v);
                      writePref(CURRENCY_KEY, v);
                      setSavedNote(true);
                    }}
                  />
                </div>
                <p className="cl-settings-note">
                  <strong>Disimpan, belum berpengaruh:</strong> pilihan mata
                  uang tersimpan di perangkat ini. Angka keuangan di layar game
                  saat ini masih ditampilkan dalam Euro (estimasi game).
                </p>
              </section>
            )}

            {category === "grafis" && (
              <section aria-label="Grafis">
                <h2>Kualitas Grafis</h2>
                <div className="cl-settings-gfx-grid">
                  {GRAPHICS_CARDS.map((g) => (
                    <button
                      key={g.mode}
                      type="button"
                      data-testid={`graphics-mode-${g.mode}`}
                      aria-pressed={gfx.qualityMode === g.mode}
                      className="cl-settings-gfx-card"
                      data-active={gfx.qualityMode === g.mode}
                      onClick={() =>
                        update({
                          qualityMode: g.mode,
                          quality: g.mode === "auto" ? gfx.quality : g.mode,
                        })
                      }
                    >
                      <span className="cl-settings-gfx-label">{g.label}</span>
                      <span className="cl-settings-gfx-desc">{g.desc}</span>
                    </button>
                  ))}
                </div>
                <p className="cl-settings-note">
                  Kualitas grafis tersimpan dan berlaku juga di Stadion 3D.
                  Saat ini:{" "}
                  <strong data-testid="graphics-current">
                    {gfx.qualityMode === "auto"
                      ? `Auto (kualitas dasar ${gfx.quality})`
                      : gfx.qualityMode}
                  </strong>
                </p>
                <div className="cl-settings-row">
                  <span>Bayangan dinamis (Stadion 3D)</span>
                  <GameToggle
                    checked={gfx.shadows}
                    testId="settings-shadows"
                    onChange={(v) => update({ shadows: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Kualitas adaptif (turun otomatis bila fps rendah)</span>
                  <GameToggle
                    checked={gfx.adaptive}
                    testId="settings-adaptive"
                    onChange={(v) => update({ adaptive: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Kualitas animasi</span>
                  <GameSelect
                    label="Kualitas animasi"
                    value={gfx.animationQuality}
                    testId="settings-animation"
                    options={[
                      { value: "full", label: "Penuh" },
                      { value: "reduced", label: "Dikurangi" },
                      { value: "off", label: "Mati" },
                    ]}
                    onChange={(v) =>
                      update({
                        animationQuality: v as GameGraphicsSettings["animationQuality"],
                      })
                    }
                  />
                </div>
              </section>
            )}

            {category === "tampilan" && (
              <section aria-label="Tampilan">
                <h2>Kepadatan UI</h2>
                <div
                  className="cl-settings-segmented"
                  role="group"
                  aria-label="Kepadatan UI"
                >
                  {DENSITIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      data-testid={`ui-density-${d}`}
                      aria-pressed={gfx.uiDensity === d}
                      className="cl-settings-seg"
                      data-active={gfx.uiDensity === d}
                      onClick={() => update({ uiDensity: d })}
                    >
                      {d === "compact"
                        ? "Compact"
                        : d === "standard"
                          ? "Standard"
                          : "Expanded"}
                    </button>
                  ))}
                </div>
                <p className="cl-settings-note">
                  Kepadatan UI mengubah ukuran tombol dan jarak antar elemen di
                  seluruh layar game. Saat ini:{" "}
                  <strong data-testid="ui-density-current">{gfx.uiDensity}</strong>
                  {savedNote ? " — tersimpan." : ""}
                </p>
                <p className="cl-settings-note">
                  Compact cocok untuk layar landscape pendek (mis. 844×390);
                  Expanded untuk layar besar.
                </p>
              </section>
            )}

            {category === "laga" && (
              <section aria-label="Pengaturan laga">
                <h2>
                  Pengaturan Laga
                  <StoredBadge />
                </h2>
                <div className="cl-settings-row">
                  <span>Kamera laga</span>
                  <GameSelect
                    label="Kamera"
                    value={matchPrefs.camera}
                    testId="settings-match-camera"
                    options={[
                      { value: "broadcast", label: "Broadcast" },
                      { value: "tactical", label: "Taktikal" },
                      { value: "sideline", label: "Pinggir Lapangan" },
                      { value: "aerial", label: "Udara" },
                    ]}
                    onChange={(v) => setMatch({ camera: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Kecepatan highlight</span>
                  <GameSelect
                    label="Kecepatan highlight"
                    value={matchPrefs.highlightSpeed}
                    testId="settings-match-speed"
                    options={[
                      { value: "1x", label: "1× (normal)" },
                      { value: "2x", label: "2×" },
                      { value: "4x", label: "4×" },
                    ]}
                    onChange={(v) => setMatch({ highlightSpeed: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Tampilkan replay</span>
                  <GameToggle
                    checked={matchPrefs.showReplays}
                    testId="settings-match-replays"
                    onChange={(v) => setMatch({ showReplays: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Replay gol</span>
                  <GameToggle
                    checked={matchPrefs.goalReplays}
                    testId="settings-match-goal-replays"
                    onChange={(v) => setMatch({ goalReplays: v })}
                  />
                </div>
                <p className="cl-settings-note">
                  <strong>Disimpan, belum berpengaruh:</strong> pengaturan ini
                  tersimpan di perangkat ini, tetapi belum ada layar laga yang
                  membacanya — kamera, replay, dan kecepatan laga saat ini
                  memakai bawaan game.
                </p>
              </section>
            )}

            {category === "aksesibilitas" && (
              <section aria-label="Aksesibilitas">
                <h2>
                  Aksesibilitas
                  <StoredBadge />
                </h2>
                <div className="cl-settings-row">
                  <span>Mode buta warna</span>
                  <GameToggle
                    checked={a11y.colorBlind}
                    testId="settings-a11y-colorblind"
                    onChange={(v) => setA11yPref({ colorBlind: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Teks berkedip mati</span>
                  <GameToggle
                    checked={a11y.flashingTextOff}
                    testId="settings-a11y-flashing"
                    onChange={(v) => setA11yPref({ flashingTextOff: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Suara mati (aksesibilitas)</span>
                  <GameToggle
                    checked={a11y.soundsOff}
                    testId="settings-a11y-sounds"
                    onChange={(v) => {
                      // Dua arah: ON mematikan suara, OFF menghidupkan
                      // kembali (sebelumnya OFF tidak menghidupkan lagi).
                      setA11yPref({ soundsOff: v });
                      gameSound.setEnabled(!v);
                      setSoundOn(!v);
                      if (!v) gameSound.playClick();
                    }}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Haptik — ketukan UI</span>
                  <GameToggle
                    checked={a11y.hapticsUi}
                    testId="settings-a11y-haptics-ui"
                    onChange={(v) => setA11yPref({ hapticsUi: v })}
                  />
                </div>
                <div className="cl-settings-row">
                  <span>Haptik — event laga</span>
                  <GameToggle
                    checked={a11y.hapticsMatch}
                    testId="settings-a11y-haptics-match"
                    onChange={(v) => setA11yPref({ hapticsMatch: v })}
                  />
                </div>
                <p className="cl-settings-note">
                  <strong>Disimpan, belum berpengaruh:</strong> pengaturan
                  aksesibilitas tersimpan di perangkat ini, tetapi belum ada
                  layar yang menerapkannya. Pengecualian: tombol
                  &ldquo;Suara mati&rdquo; di atas langsung mematikan dan
                  menghidupkan suara. Mode buta warna dan haptik diterapkan
                  bertahap di pembaruan aksesibilitas.
                </p>
              </section>
            )}

            {category === "penyimpanan" && (
              <section aria-label="Penyimpanan">
                <h2>Penyimpanan</h2>
                <div className="cl-settings-row">
                  <span>
                    Autosave mingguan
                    <StoredBadge />
                  </span>
                  <GameToggle
                    checked={autosave}
                    testId="settings-autosave"
                    onChange={(v) => {
                      setAutosave(v);
                      writePref(AUTOSAVE_KEY, v ? "on" : "off");
                      setSavedNote(true);
                    }}
                  />
                </div>
                <p className="cl-settings-note">
                  <strong>Disimpan, belum berpengaruh:</strong> saat ini belum
                  ada kode yang menjalankan autosave mingguan — progres karier
                  hanya tersimpan lewat save manual. Save manual tersedia lewat
                  layar Load Game — 3 slot manual per karier game, plus save
                  lama yang tetap tersimpan dan tidak dihapus.
                </p>
                <p className="cl-settings-note">
                  Pengaturan bahasa, kontrol keyboard, dan aksesibilitas
                  lainnya ada di kategori masing-masing di kiri.
                </p>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
