// COACHLINE — Unit test: logika OrientationGate (murni, tanpa browser).
import { describe, expect, it } from "vitest";
import {
  decideOrientationGate,
  type OrientationGateInput,
} from "@/lib/game/orientation";

function input(overrides: Partial<OrientationGateInput>): OrientationGateInput {
  return {
    isLandscape: false,
    lockSupported: true,
    lockOutcome: "not-attempted",
    ...overrides,
  };
}

describe("decideOrientationGate", () => {
  it("landscape → ok, tanpa prompt", () => {
    expect(decideOrientationGate(input({ isLandscape: true }))).toBe("ok");
  });

  it("portrait + lock tersedia + belum dicoba → try-lock dulu", () => {
    expect(decideOrientationGate(input({}))).toBe("try-lock");
  });

  it("portrait + lock berhasil → ok", () => {
    expect(
      decideOrientationGate(input({ lockOutcome: "succeeded" })),
    ).toBe("ok");
  });

  it("portrait + lock gagal → tampilkan instruksi rotasi", () => {
    expect(decideOrientationGate(input({ lockOutcome: "failed" }))).toBe(
      "show-rotate-prompt",
    );
  });

  it("portrait + lock tak didukung (iOS/desktop) → tampilkan instruksi rotasi", () => {
    expect(
      decideOrientationGate(input({ lockSupported: false })),
    ).toBe("show-rotate-prompt");
  });

  it("portrait SELALU menampilkan instruksi rotasi — tidak ada dismiss (B1-A)", () => {
    // Dulu ada field `dismissed` ("Lanjutkan dalam Portrait") yang
    // membiarkan pengguna masuk ke game portrait yang rusak. Field itu
    // dihapus: tidak ada lagi input apa pun yang mengubah portrait
    // menjadi "ok" tanpa lock berhasil / viewport landscape.
    const cases: OrientationGateInput[] = [
      input({ lockOutcome: "failed" }),
      input({ lockSupported: false }),
      input({ lockSupported: false, lockOutcome: "failed" }),
    ];
    for (const c of cases) {
      expect(decideOrientationGate(c)).toBe("show-rotate-prompt");
    }
    expect("dismissed" in input({})).toBe(false);
  });
});
