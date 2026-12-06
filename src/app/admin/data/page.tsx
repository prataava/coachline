// COACHLINE — Admin Data Dashboard INTERNAL (§9 spec).
//
// BUKAN UI game dan BUKAN bagian shell game: halaman internal untuk
// memonitor sinkronisasi Global Football Data Engine. Route ini TIDAK
// ditautkan dari main menu game.
//
// Menampilkan: jumlah record per status verifikasi, per sumber, last
// updated, konflik reconciliation yang belum terselesaikan, record
// Missing data, dan kekurangan field identitas (founded, website,
// warna, nickname — semuanya masih kosong untuk 250 klub registry).
// Sinkronisasi provider nyata saat ini SPEC-ONLY (tanpa kunci API).

import "@/components/coach/legacy-glass.css";
import { CLUB_IDENTITIES, CLUB_REGISTRY } from "@/lib/data/identity";
import {
  NoopProviderAdapter,
  SyncStore,
  VERIFICATION_STATUSES,
  type GlobalClub,
  type VerificationStatus,
} from "@/lib/data/engine";

export const dynamic = "force-static";

const PROVIDERS = ["API-Football", "Sportmonks", "football-data.org"];

function registryToGlobalClub(entry: (typeof CLUB_REGISTRY)[number]): GlobalClub {
  return {
    id: entry.stableId,
    kind: "club",
    officialName: entry.officialName,
    country: entry.country,
    // leagueId stabil kompetisi butuh LegacyIdMap penuh (13 liga) —
// halaman ini hanya memakai registry klub, jadi dibiarkan null di sini.
    leagueId: null,
    stadium: entry.stadium,
    foundedYear: null,
    provenance: {
      source: { kind: "manual-research", name: entry.source, url: entry.sourceUrl ?? undefined },
      dateRetrieved: entry.asOf,
      lastUpdated: entry.asOf,
      verificationStatus: entry.verificationStatus,
      confidence: 70,
      licenseStatus: "not-applicable",
    },
    changeHistory: [],
  };
}

function isStatus(value: string | undefined): value is VerificationStatus {
  return (
    typeof value === "string" &&
    (VERIFICATION_STATUSES as readonly string[]).includes(value)
  );
}

export default async function AdminDataPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const params = await searchParams;
  const statusFilter = isStatus(params.status) ? params.status : undefined;
  const query = (params.q ?? "").trim().toLowerCase();

  // Snapshot engine dari registry 250 klub (read-only).
  const store = new SyncStore();
  for (const entry of CLUB_REGISTRY) {
    store.upsert(registryToGlobalClub(entry));
  }
  const snapshot = store.snapshot();
  const providerResults = await Promise.all(
    PROVIDERS.map((name) => new NoopProviderAdapter(name).sync(store)),
  );

  // Kekurangan field identitas: semua field ini belum ada di DB lama.
  const missingFields = {
    foundedYear: CLUB_IDENTITIES.filter((c) => c.foundedYear === null).length,
    officialWebsite: CLUB_IDENTITIES.filter((c) => c.officialWebsite === null).length,
    colors: CLUB_IDENTITIES.filter((c) => c.colors.length === 0).length,
    nickname: CLUB_IDENTITIES.filter((c) => c.nickname === null).length,
    shortName: CLUB_IDENTITIES.filter((c) => c.shortName === null).length,
  };
  const crestUnknown = CLUB_IDENTITIES.filter(
    (c) => c.currentCrest?.licenseStatus === "unknown",
  ).length;

  const rows = CLUB_IDENTITIES.filter((club) => {
    if (statusFilter && club.verificationStatus !== statusFilter) return false;
    if (
      query &&
      !club.officialName.toLowerCase().includes(query) &&
      !(club.country ?? "").toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });

  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8" style={{ minHeight: "100vh" }}>
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">Internal · Bukan UI Game</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Admin Data — Global Football Data Engine</h1>
        </div>
      </header>
      <p style={{ color: "var(--cl-text-2)", marginTop: 12 }}>
        Dashboard internal (bukan UI game). Snapshot digenerate{" "}
        {new Date(snapshot.generatedAt).toLocaleString("id-ID")}. Sinkronisasi
        provider nyata: <strong>spec-only</strong> — tidak ada kunci API yang
        dikonfigurasi.
      </p>

      <section style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
        <StatCard label="Total record klub" value={String(snapshot.totalRecords)} />
        <StatCard label="Last updated" value={snapshot.lastUpdated ?? "—"} />
        <StatCard label="Konflik belum selesai" value={String(snapshot.unresolvedConflicts.length)} />
        <StatCard label="Record Missing data" value={String(snapshot.missingData.length)} />
        <StatCard label="Crest lisensi unknown" value={`${crestUnknown} / ${CLUB_IDENTITIES.length}`} />
      </section>

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>Per status verifikasi</h2>
      <div className="cl-table-scroll"><table className="cl-dense-table" style={tableStyle}>
        <thead>
          <tr><th style={thStyle}>Status</th><th style={thStyle}>Jumlah klub</th></tr>
        </thead>
        <tbody>
          {VERIFICATION_STATUSES.map((status) => (
            <tr key={status}>
              <td style={tdStyle}>{status}</td>
              <td style={tdStyle}>{snapshot.byStatus[status]}</td>
            </tr>
          ))}
        </tbody>
      </table></div>

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>Status sinkronisasi provider</h2>
      <div className="cl-table-scroll"><table className="cl-dense-table" style={tableStyle}>
        <thead>
          <tr><th style={thStyle}>Provider</th><th style={thStyle}>Status</th><th style={thStyle}>Keterangan</th></tr>
        </thead>
        <tbody>
          {providerResults.map((r) => (
            <tr key={r.provider}>
              <td style={tdStyle}>{r.provider}</td>
              <td style={tdStyle}>{r.status}</td>
              <td style={tdStyle}>{r.message}</td>
            </tr>
          ))}
        </tbody>
      </table></div>

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>Kekurangan data identitas (250 klub registry)</h2>
      <p style={{ color: "var(--cl-text-2)" }}>
        Field-field ini tidak ada di database lama — tampil sebagai data yang
        belum diketahui, bukan karangan.
      </p>
      <div className="cl-table-scroll"><table className="cl-dense-table" style={tableStyle}>
        <thead>
          <tr><th style={thStyle}>Field</th><th style={thStyle}>Belum diketahui</th></tr>
        </thead>
        <tbody>
          {Object.entries(missingFields).map(([field, count]) => (
            <tr key={field}>
              <td style={tdStyle}>{field}</td>
              <td style={tdStyle}>{count} / {CLUB_IDENTITIES.length}</td>
            </tr>
          ))}
        </tbody>
      </table></div>

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>
        Konflik reconciliation belum terselesaikan ({snapshot.unresolvedConflicts.length})
      </h2>
      {snapshot.unresolvedConflicts.length === 0 ? (
        <p style={{ color: "var(--cl-text-2)" }}>
          Tidak ada konflik terbuka — belum ada sinkronisasi multi-provider
          yang berjalan, jadi belum ada klaim yang bertentangan.
        </p>
      ) : (
        <ul>
          {snapshot.unresolvedConflicts.map((c, i) => (
            <li key={i}>
              {c.entityId} — {c.field}: {c.claims.map((cl) => `${cl.value} (${cl.source})`).join(" vs ")}
            </li>
          ))}
        </ul>
      )}

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>Record Missing data ({snapshot.missingData.length})</h2>
      {snapshot.missingData.length === 0 ? (
        <p style={{ color: "var(--cl-text-2)" }}>
          Tidak ada record klub berstatus Missing data — semua 250 klub punya
          sumber tercatat. Field identitas yang kosong tetap tercatat di tabel
          kekurangan data di atas.
        </p>
      ) : (
        <ul>
          {snapshot.missingData.map((r) => (
            <li key={r.id}>{r.label} ({r.kind})</li>
          ))}
        </ul>
      )}

      <h2 className="cl-section-label" style={{ marginTop: 28 }}>Registry klub ({rows.length} dari {CLUB_IDENTITIES.length})</h2>
      <form method="get" style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <select name="status" defaultValue={statusFilter ?? ""} style={inputStyle}>
          <option value="">Semua status</option>
          {VERIFICATION_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          name="q"
          defaultValue={params.q ?? ""}
          placeholder="Cari nama klub / negara…"
          style={{ ...inputStyle, flex: 1 }}
        />
        <button type="submit" style={{ ...inputStyle, cursor: "pointer" }}>Filter</button>
      </form>
      <div className="cl-table-scroll"><table className="cl-dense-table" style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Klub</th>
            <th style={thStyle}>Stable ID</th>
            <th style={thStyle}>Negara</th>
            <th style={thStyle}>Stadion</th>
            <th style={thStyle}>Status verifikasi</th>
            <th style={thStyle}>Lisensi crest</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((club) => (
            <tr key={club.stableId}>
              <td style={tdStyle}>{club.officialName}</td>
              <td style={tdStyle}><code>{club.stableId}</code></td>
              <td style={tdStyle}>{club.country ?? "—"}</td>
              <td style={tdStyle}>{club.stadium ?? "—"}</td>
              <td style={tdStyle}>{club.verificationStatus}</td>
              <td style={tdStyle}>{club.currentCrest?.licenseStatus ?? "unknown"}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p style={{ color: "var(--cl-text-2)", marginTop: 16 }}>
        Sumber per klub tercatat di registry (dataSource). Crest klub memakai
        placeholder original (monogram) karena lisensi crest belum
        terverifikasi — tidak ada crest resmi yang diklaim atau ditampilkan.
      </p>
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="cl-glass-card" style={{ minWidth: 160 }}>
      <div style={{ fontSize: 12, color: "var(--cl-text-2)" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

const tableStyle: React.CSSProperties = {
  borderCollapse: "collapse",
  width: "100%",
  marginTop: 8,
  fontSize: 14,
};
const thStyle: React.CSSProperties = {
  borderBottom: "1px solid var(--cl-border)",
  textAlign: "left",
  padding: "6px 8px",
  color: "var(--cl-text-2)",
};
const tdStyle: React.CSSProperties = {
  borderBottom: "1px solid rgba(255, 255, 255, 0.06)",
  padding: "6px 8px",
};
const inputStyle: React.CSSProperties = {
  background: "rgba(14, 25, 48, 0.72)",
  color: "var(--cl-text)",
  border: "1px solid var(--cl-border)",
  borderRadius: 6,
  padding: "6px 10px",
};
