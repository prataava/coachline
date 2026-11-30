import Link from "next/link";

const NAV = [
  { href: "/creator", label: "Buat Pelatih", desc: "Manager Creator" },
  { href: "/career", label: "Karier", desc: "Pilih klub & kontrak" },
  { href: "/squad", label: "Skuad", desc: "Lineup & pemain" },
  { href: "/players", label: "Database Pemain", desc: "Cari & profil pemain" },
  { href: "/tactics", label: "Taktik", desc: "Formasi & instruksi" },
  { href: "/training", label: "Latihan", desc: "Jadwal & perkembangan" },
  { href: "/saves", label: "Save Game", desc: "Slot karier" },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-10">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          REAL FOOTBALL MANAGER
        </p>
        <h1 className="mt-2 text-5xl font-black tracking-tight">
          COACH<span className="text-pitch-500">LINE</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Simulasi kehidupan pelatih sepak bola profesional. Buat karakter
          pelatihmu, pilih klub, susun taktik, pimpin latihan, dan bangun
          karier dari nol sampai legenda.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-night-600 bg-night-800 p-5 transition hover:border-pitch-500 hover:bg-night-700"
          >
            <h2 className="text-lg font-bold">{item.label}</h2>
            <p className="mt-1 text-sm text-zinc-400">{item.desc}</p>
          </Link>
        ))}
      </div>

      <p className="mt-10 text-xs text-zinc-500">
        Data pemain: hasil riset manual musim 2026/27 (sumber tercatat) untuk
        liga yang terverifikasi; bagian yang belum terverifikasi ditandai
        SIMULASI. Rating atribut adalah estimasi game, bukan data resmi.
      </p>
    </main>
  );
}
