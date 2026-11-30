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
    dismissed: false,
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

  it("pengguna pilih 'Lanjutkan dalam Portrait' → ok meski portrait", () => {
    expect(
      decideOrientationGate(
        input({ lockSupported: false, dismissed: true }),
      ),
    ).toBe("ok");
  });

  it("dismiss menang atas lock yang gagal", () => {
    expect(
      decideOrientationGate(input({ lockOutcome: "failed", dismissed: true })),
    ).toBe("ok");
  });
});
