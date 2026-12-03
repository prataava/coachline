// Komponen + util bersama untuk skeleton Online Play.
// ATURAN: file ini hanya berisi UI penanda status — tidak ada koneksi server,
// tidak ada pertandingan nyata. Semua yang belum berfungsi HARUS
// memakai <SoonBadge /> dan berlabel "Segera Hadir — Butuh Server".
// Pengecualian: Draft Arena lokal BISA dimainkan (lihat layar Online di
// game, /game/online) — jadi penanda server harus menyebutkannya.

export function SoonBadge({ label = "Segera Hadir" }: { label?: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-300">
      {label}
    </span>
  );
}

export function ServerNotice() {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
      <p className="font-semibold">Multiplayer online belum tersedia.</p>
      <p className="mt-1 text-amber-200/80">
        Mode berlabel &ldquo;Segera Hadir — Butuh Server&rdquo; belum bisa
        dimainkan. Draft Arena lokal bisa dimainkan.
      </p>
    </div>
  );
}

/** Generate kode room LOKAL di browser — BUKAN room sungguhan.
 *  Kode ini tidak terdaftar di server mana pun dan tidak bisa dipakai
 *  mengundang siapa pun. Dipakai hanya sebagai pratinjau format kode
 *  (MBR-XXXXXX) sampai server lobby tersedia. */
export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa 0/O, 1/I
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return `MBR-${code}`;
}
