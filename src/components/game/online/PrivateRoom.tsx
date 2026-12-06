// COACHLINE Phase 3 — Private Room (ONLINE-HONEST, Gelombang 2B).
//
// UI pembuatan kode room yang JUJUR: kode CL-XXXXXX digenerate lokal
// HANYA sebagai pratinjau format — tidak ada room aktif, tidak ada
// server lobby yang mendaftarkan kode ini, dan tidak ada pemain lain
// yang bisa bergabung. Format MBR-XXXXX TIDAK dipakai — itu MainBareng.
"use client";

import { useState } from "react";
import { generateRoomCode, isValidRoomCodeFormat } from "./room-code";
import { RCheck } from "../r-icons";

export default function PrivateRoom() {
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /** O4: pesan saat salin ke clipboard gagal. */
  const [copyError, setCopyError] = useState<string | null>(null);
  const [checkInput, setCheckInput] = useState("");
  const [checkResult, setCheckResult] = useState<string | null>(null);

  function createCode() {
    setCode(generateRoomCode());
    setCopied(false);
    setCopyError(null);
    setCheckResult(null);
  }

  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setCopyError(null);
    } catch {
      // O4: clipboard ditolak (izin / konteks tidak aman) — jangan diam:
      // tampilkan kode agar bisa disalin manual.
      setCopied(false);
      setCopyError(`Gagal menyalin — salin manual: ${code}`);
    }
  }

  function checkCode() {
    const value = checkInput.trim().toUpperCase();
    if (!value) {
      setCheckResult("Masukkan kode room dulu (contoh: CL-ABC123).");
      return;
    }
    if (!isValidRoomCodeFormat(value)) {
      setCheckResult(
        "Format tidak valid. Kode room COACHLINE: CL- + 6 karakter huruf/angka (tanpa 0/O/1/I).",
      );
      return;
    }
    setCheckResult(
      `Format ${value} valid, TAPI tidak ada server lobby untuk memverifikasi apakah room ini benar-benar ada. Kode room belum bisa dipakai mengundang siapa pun sampai server tersedia.`,
    );
  }

  return (
    <div className="cl-online-panel cl-glass cl-anim-enter" data-testid="private-room">
      <h2>Private Room</h2>
      <p className="cl-online-hint">
        Buat kode room untuk bermain dengan teman — begitu server lobby
        tersedia. Hari ini kode di bawah ini <strong>hanya pratinjau format
        </strong>: tidak terdaftar di server mana pun dan tidak bisa dipakai
        mengundang siapa pun.
      </p>

      {code ? (
        <p className="cl-online-room-code" data-testid="room-code">
          {code}
        </p>
      ) : (
        <p className="cl-online-room-empty">
          Belum ada kode. Tekan tombol di bawah untuk melihat contoh format
          kode room COACHLINE.
        </p>
      )}

      <div className="cl-online-room-actions">
        <button
          type="button"
          data-testid="room-generate"
          className="cl-online-primary"
          onClick={createCode}
        >
          {code ? "Buat Kode Baru" : "Buat Kode Room (Pratinjau)"}
        </button>
        {code && (
          <button
            type="button"
            data-testid="room-copy"
            className="cl-online-ghost"
            onClick={copyCode}
          >
            {copied ? (<><RCheck size={14} /> Disalin</>) : "Salin Kode"}
          </button>
        )}
      </div>
      {copyError && (
        <p className="cl-online-error" role="alert" data-testid="room-copy-error">
          {copyError}
        </p>
      )}

      <div className="cl-online-notice" style={{ marginTop: 18 }}>
        <p>
          <strong>Room ini TIDAK aktif.</strong>
        </p>
        <p>
          Tidak ada server lobby, tidak ada daftar room, dan tidak ada
          pemain lain yang bisa memasukkan kode ini. Room sungguhan butuh
          server lobby — belum tersedia.
        </p>
      </div>

      <div className="cl-online-check">
        <h3 className="cl-online-section-title">Cek Kode Room</h3>
        <p className="cl-online-hint">
          Punya kode dari teman? Cek formatnya di sini — hasilnya tetap
          jujur: tanpa server, kode tidak bisa diverifikasi sebagai room
          yang ada.
        </p>
        <div className="cl-online-check-row">
          <input
            type="text"
            data-testid="room-check-input"
            className="cl-online-input"
            placeholder="CL-XXXXXX"
            aria-label="Kode room"
            value={checkInput}
            maxLength={9}
            onChange={(e) => setCheckInput(e.target.value)}
          />
          <button
            type="button"
            data-testid="room-check-btn"
            className="cl-online-primary"
            style={{ marginTop: 0 }}
            onClick={checkCode}
          >
            Cek Kode
          </button>
        </div>
        {checkResult && (
          <p className="cl-online-check-result" data-testid="room-check-result">
            {checkResult}
          </p>
        )}
      </div>
    </div>
  );
}
