import Link from "next/link";
import "@/components/coach/legacy-glass.css";
import { ServerNotice, SoonBadge } from "./_shared";

// Menu online: semuanya "Segera Hadir — Butuh Server" dan BUKAN tautan.
// Tidak ada satu pun yang boleh diklik menuju pertandingan online palsu.
const MENU = [
  {
    label: "Room — Friendly",
    desc: "Buat room (kode lokal) atau masuk dengan kode room.",
    status: "Segera Hadir — Butuh Server",
  },
  {
    label: "Matchmaking — Online Versus 1v1",
    desc: "Cari lawan seimbang berdasarkan rating. Mode ranking.",
    status: "Segera Hadir — Butuh Server",
  },
  {
    label: "Teman",
    desc: "Daftar teman, undang bertanding, lihat siapa yang online.",
    status: "Segera Hadir — Butuh Server",
  },
  {
    label: "Leaderboard",
    desc: "Peringkat pemain Online Versus berdasarkan rating.",
    status: "Segera Hadir — Butuh Server",
  },
];

export default function OnlineLobbyPage() {
  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-10">
      <header className="cl-topbar mb-6">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          PLAY CENTER — ONLINE
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Online <span className="text-pitch-500">Play</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Bertanding melawan pemain sungguhan: undang teman lewat room code,
          cari lawan lewat matchmaking, atau panjat leaderboard. Satu
          pertandingan 11v11 melawan AI didahulukan — online adalah fase
          berikutnya.
        </p>
      </header>

      <ServerNotice />

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {MENU.map((item) => (
          <article
            key={item.label}
            className="cl-glass-card-muted"
            aria-label={`${item.label} — ${item.status}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">{item.label}</h2>
              <SoonBadge label={item.status} />
            </div>
            <p className="mt-2 text-sm text-zinc-400">{item.desc}</p>
            <p className="mt-3 text-sm text-zinc-500">
              Belum bisa dimainkan — butuh server.
            </p>
          </article>
        ))}
      </div>

      <p className="mt-6 text-sm text-zinc-500">
        Sementara server belum ada, pertandingan yang bisa dimainkan adalah
        Quick Match melawan AI. Kembali ke{" "}
        <Link href="/play" className="font-semibold text-pitch-400 underline">
          Play Center
        </Link>{" "}
        untuk bermain melawan AI.
      </p>
    </main>
  );
}
