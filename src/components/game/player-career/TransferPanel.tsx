// COACHLINE Phase 3 — Panel transfer & negosiasi kontrak Player Career.
// Tawaran transfer deterministik (seed minggu), minta transfer
// (konsekuensi: hubungan pelatih turun), terima/tolak tawaran, dan
// negosiasi kontrak dengan batas gaji klub yang jelas.
"use client";

import { useState } from "react";
import {
  clubMaxSalary,
  generateTransferOffers,
  negotiateContract,
  requestTransfer,
  respondToOffer,
  type ClubOption,
  type PlayerCareer,
  type TransferOffer,
} from "@/lib/game/player-career-store";

interface TransferPanelProps {
  career: PlayerCareer;
  clubs: ClubOption[];
  onUpdate: (next: PlayerCareer) => void;
}

export default function TransferPanel({
  career,
  clubs,
  onUpdate,
}: TransferPanelProps) {
  const offers = generateTransferOffers(career, clubs);
  const maxSalary = clubMaxSalary(career);
  const [salaryInput, setSalaryInput] = useState<number>(
    career.contract.salaryPerYear,
  );
  const [yearsInput, setYearsInput] = useState<number>(3);
  const [negotiation, setNegotiation] = useState<{
    accepted: boolean;
    message: string;
    counterSalary: number | null;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const askTransfer = () => {
    onUpdate(requestTransfer(career));
    setNotice(
      "Permintaan transfer disampaikan. Hubungan dengan pelatih memburuk (−5). Tawaran baru muncul tiap minggu.",
    );
  };

  const answer = (offer: TransferOffer, accept: boolean) => {
    onUpdate(respondToOffer(career, offer, accept));
    setNotice(
      accept
        ? `Transfer ke ${offer.clubName} selesai. Status skuad kembali ke Rotasi — buktikan dirimu di klub baru.`
        : `Tawaran ${offer.clubName} ditolak.`,
    );
  };

  const negotiate = () => {
    const result = negotiateContract(career, {
      salaryPerYear: salaryInput,
      durationYears: yearsInput,
    });
    setNegotiation({
      accepted: result.accepted,
      message: result.message,
      counterSalary: result.counterSalary,
    });
    onUpdate(result.career);
  };

  const acceptCounter = () => {
    if (negotiation?.counterSalary == null) return;
    const result = negotiateContract(career, {
      salaryPerYear: negotiation.counterSalary,
      durationYears: yearsInput,
    });
    setNegotiation({
      accepted: result.accepted,
      message: result.message,
      counterSalary: result.counterSalary,
    });
    onUpdate(result.career);
  };

  return (
    <div className="cl-pc-two">
      <section className="cl-pc-card cl-glass">
        <h2>Tawaran Masuk (Minggu {career.week})</h2>
        <p className="cl-pc-muted">
          Tawaran dihitung dari overall, umur, dan reputasi klub peminat
          (deterministik per minggu — SIMULASI, bukan kabar resmi). Gaji dan
          biaya transfer adalah estimasi game.
        </p>
        {offers.length === 0 && (
          <p className="cl-pc-muted" style={{ marginTop: 10 }}>
            Belum ada tawaran minggu ini. Naikkan overall dan rating
            pertandinganmu, atau minta transfer agar klub lain melirik.
          </p>
        )}
        {offers.map((o) => (
          <div
            key={o.id}
            className="cl-pc-card"
            style={{ marginTop: 10, marginBottom: 0 }}
            data-testid={`pc-offer-${o.clubId}`}
          >
            <h3>
              {o.clubName} <span className="cl-pc-small">· {o.leagueName} · reputasi {o.reputation}</span>
            </h3>
            <table className="cl-pc-table">
              <tbody>
                <tr><th>Gaji ditawarkan</th><td>€{o.salaryPerYear.toLocaleString("id-ID")}/tahun</td></tr>
                <tr><th>Durasi</th><td>{o.durationYears} tahun</td></tr>
                <tr><th>Biaya transfer</th><td>€{o.transferFee.toLocaleString("id-ID")}</td></tr>
              </tbody>
            </table>
            <div className="cl-pc-actions">
              <button
                type="button"
                className="cl-pc-btn"
                data-primary="true"
                data-testid={`pc-offer-accept-${o.clubId}`}
                onClick={() => answer(o, true)}
              >
                Terima & Pindah
              </button>
              <button
                type="button"
                className="cl-pc-btn"
                data-testid={`pc-offer-decline-${o.clubId}`}
                onClick={() => answer(o, false)}
              >
                Tolak
              </button>
            </div>
          </div>
        ))}
        <div className="cl-pc-actions" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="cl-pc-btn"
            data-testid="pc-request-transfer"
            disabled={career.transferRequested}
            onClick={askTransfer}
          >
            {career.transferRequested ? "Transfer sudah diminta" : "Minta Transfer"}
          </button>
        </div>
        {notice && <div className="cl-pc-ok" style={{ marginTop: 12 }}>{notice}</div>}
      </section>

      <section className="cl-pc-card cl-glass">
        <h2>Negosiasi Kontrak — {career.clubName ?? "Tanpa Klub"}</h2>
        {career.contract.expired && (
          <div className="cl-pc-error" role="alert">
            Kontrakmu sudah HABIS. Negosiasikan perpanjangan di sini atau
            terima tawaran klub lain — sampai ada kontrak baru, kamu tidak
            dimainkan.
          </div>
        )}
        <table className="cl-pc-table">
          <tbody>
            <tr><th>Gaji saat ini</th><td>€{career.contract.salaryPerYear.toLocaleString("id-ID")}/tahun</td></tr>
            <tr><th>Sisa kontrak</th><td>{career.contract.yearsLeft} tahun (dari {career.contract.durationYears})</td></tr>
            <tr><th>Klausul lepas</th><td>€{career.contract.releaseClause.toLocaleString("id-ID")}</td></tr>
            <tr><th>Batas gaji klub</th><td>€{maxSalary.toLocaleString("id-ID")}/tahun (dari overall {career.overall} + reputasi klub {career.clubReputation})</td></tr>
          </tbody>
        </table>
        <div className="cl-pc-grid" style={{ marginTop: 12 }}>
          <div className="cl-pc-field">
            <label htmlFor="pc-neg-salary">Gaji yang kamu minta (€/tahun)</label>
            <input
              id="pc-neg-salary"
              data-testid="pc-neg-salary"
              type="number"
              min={1000}
              step={5000}
              value={salaryInput}
              onChange={(e) => setSalaryInput(Number(e.target.value))}
            />
          </div>
          <div className="cl-pc-field">
            <label htmlFor="pc-neg-years">Durasi (tahun)</label>
            <input
              id="pc-neg-years"
              data-testid="pc-neg-years"
              type="number"
              min={1}
              max={5}
              value={yearsInput}
              onChange={(e) => setYearsInput(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="cl-pc-actions">
          <button
            type="button"
            className="cl-pc-btn"
            data-primary="true"
            data-testid="pc-negotiate"
            onClick={negotiate}
          >
            Ajukan Negosiasi
          </button>
        </div>
        {negotiation && (
          <div
            className={negotiation.accepted ? "cl-pc-ok" : "cl-pc-error"}
            style={{ marginTop: 12 }}
            data-testid="pc-negotiation-result"
          >
            {negotiation.message}
            {negotiation.counterSalary != null && (
              <div className="cl-pc-actions" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="cl-pc-btn"
                  data-testid="pc-negotiate-accept-counter"
                  onClick={acceptCounter}
                >
                  Terima tawaran balik €{negotiation.counterSalary.toLocaleString("id-ID")}/tahun
                </button>
              </div>
            )}
          </div>
        )}
        <p className="cl-pc-small" style={{ marginTop: 10 }}>
          Agen: {career.agentName}. Permintaan di atas batas klub ditolak dan
          sedikit memburukkan hubungan pelatih — minta dengan perhitungan.
        </p>
      </section>
    </div>
  );
}
