// Unit test: toast imperatif (ROMBAK TOTAL, Agen A).
// showToast() me-mount sendiri ke document.body tanpa provider;
// auto-hilang setelah durasi + animasi keluar 180ms; maks 3 toast.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissAllToasts, showToast } from "./toast";

beforeEach(() => {
  vi.useFakeTimers();
  document.querySelectorAll(".cl-toast-stack").forEach((el) => el.remove());
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  document.querySelectorAll(".cl-toast-stack").forEach((el) => el.remove());
  vi.useRealTimers();
});

function toasts() {
  return [...document.querySelectorAll(".cl-toast")];
}

describe("showToast", () => {
  it("me-mount toast ke document.body dengan pesan + tone", () => {
    showToast("Klub tersimpan", "success");
    const els = toasts();
    expect(els).toHaveLength(1);
    expect(els[0].textContent).toBe("Klub tersimpan");
    expect(els[0].getAttribute("data-tone")).toBe("success");
    expect(els[0].getAttribute("role")).toBe("status");
    expect(document.querySelector(".cl-toast-stack")).not.toBeNull();
  });

  it("tone default info; opsi object + durationMs kustom", () => {
    showToast("Halo");
    expect(toasts()[0].getAttribute("data-tone")).toBe("info");
    vi.advanceTimersByTime(3200);
    expect(toasts()).toHaveLength(1);
    vi.advanceTimersByTime(200);
    expect(toasts()).toHaveLength(0);
  });

  it("auto-hilang setelah durasi default + animasi keluar 180ms", () => {
    showToast("Sebentar saja", { durationMs: 1000 });
    expect(toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    // Animasi keluar: masih ada + data-closing selama 180ms.
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0].getAttribute("data-closing")).toBe("true");
    vi.advanceTimersByTime(200);
    expect(toasts()).toHaveLength(0);
    // Stack ikut dibersihkan bila kosong.
    expect(document.querySelector(".cl-toast-stack")).toBeNull();
  });

  it("maks 3 toast: yang tertua dibuang", () => {
    showToast("satu");
    showToast("dua");
    showToast("tiga");
    showToast("empat");
    expect(toasts().map((el) => el.textContent)).toEqual([
      "dua",
      "tiga",
      "empat",
    ]);
  });

  it("pesan dirender sebagai teks, bukan markup (aman injeksi)", () => {
    showToast("<b>tebal</b><script>alert(1)</script>");
    const el = toasts()[0];
    expect(el.querySelector("b")).toBeNull();
    expect(el.querySelector("script")).toBeNull();
    expect(el.textContent).toBe("<b>tebal</b><script>alert(1)</script>");
  });

  it("dismissAllToasts membersihkan semuanya", () => {
    showToast("satu");
    showToast("dua");
    dismissAllToasts();
    expect(toasts()).toHaveLength(0);
    expect(document.querySelector(".cl-toast-stack")).toBeNull();
  });
});
