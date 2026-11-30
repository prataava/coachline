// COACHLINE — Factory provider (Impl-1).
//
// Pemilihan provider HANYA lewat environment backend:
//   FOOTBALL_PROVIDER=sample        (default — database lokal hasil merge
//                                    riset manual, tanpa key, tanpa jaringan)
//   FOOTBALL_PROVIDER=api-football (stub "not configured" sampai key +
//                                    klien diimplementasikan, lihat
//                                    api-football-provider.ts)
//   FOOTBALL_PROVIDER=sportmonks   (stub "not configured", lihat
//                                    sportmonks-provider.ts)
//
// File ini HANYA boleh diimpor dari kode server (Route Handler / sync
// worker). JANGAN diimpor dari komponen client — nilai env backend tidak
// boleh bocor ke frontend.

import { ApiFootballProvider } from "./api-football-provider";
import { SampleFootballProvider } from "./sample-provider";
import { SportmonksProvider } from "./sportmonks-provider";
import type { FootballDataProvider } from "./types";

export type { FootballDataProvider } from "./types";
export { ApiFootballProvider } from "./api-football-provider";
export { SampleFootballProvider } from "./sample-provider";
export { SportmonksProvider } from "./sportmonks-provider";

/**
 * Kembalikan provider aktif berdasarkan env backend. Nilai yang tidak
 * dikenal jatuh kembali ke sample provider (mode data lokal).
 */
export function getFootballProvider(): FootballDataProvider {
  const name =
    typeof process !== "undefined"
      ? process.env.FOOTBALL_PROVIDER?.trim().toLowerCase()
      : undefined;
  switch (name) {
    case "api-football":
      return new ApiFootballProvider();
    case "sportmonks":
      return new SportmonksProvider();
    case "sample":
    case undefined:
    case "":
    default:
      return new SampleFootballProvider();
  }
}
