// COACHLINE Phase 3 — Kode room COACHLINE (ONLINE-HONEST).
//
// Format SENDIRI: CL-XXXXXX (6 karakter, huruf+angka tanpa karakter
// ambigu 0/O, 1/I). Format MBR-XXXXX TIDAK BOLEH dipakai — itu MainBareng.
//
// BATASAN JUJUR: kode yang digenerate di sini HANYA pratinjau format.
// Tidak ada server lobby yang mendaftarkan kode ini, dan tidak ada
// pemain lain yang bisa bergabung. Dipakai sampai server tersedia.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa 0/O, 1/I

export function generateRoomCode(): string {
  const bytes = new Uint32Array(6);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return `CL-${code}`;
}

/** Validasi format kode room COACHLINE (untuk input "cek kode"). */
export function isValidRoomCodeFormat(code: string): boolean {
  return /^CL-[A-HJ-NP-Z2-9]{6}$/.test(code.trim().toUpperCase());
}
