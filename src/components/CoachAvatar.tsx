// COACHLINE — CoachAvatar (Impl-2).
// Avatar pelatih 3D PROSEDURAL REALISTIS (tanpa foto asli — tidak ada foto
// berlisensi yang dipakai di creator ini). Proporsi tubuh/wajah, material
// kulit MeshStandardMaterial + pencahayaan ambient + directional +
// hemisphere yang natural; tanpa outline, tanpa warna flat terang/neon,
// tanpa art kartun/emoji. Drag untuk memutar. Aman di SSR: Three.js hanya
// diimpor di dalam useEffect (guard typeof window).
"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE from "three";
import type { Manager, OutfitId } from "@/lib/data/types";
import { getGraphicsQuality } from "@/lib/store/career-store";

export type AvatarQuality = "ultra" | "high" | "medium" | "low";

export const OUTFIT_META: Record<
  OutfitId,
  { label: string; desc: string }
> = {
  formal: { label: "Formal Manager", desc: "Jas gelap, kemeja putih, dasi" },
  training: { label: "Training Outfit", desc: "Polo latihan + celana training" },
  tracksuit: { label: "Tracksuit", desc: "Jaket training klub + celana senada" },
  polo: { label: "Polo Shirt", desc: "Polo kasual + celana chino" },
  matchday: { label: "Matchday Outfit", desc: "Jaket matchday + celana gelap" },
  winter: { label: "Winter Outfit", desc: "Mantel tebal + syal klub" },
};

/** Warna outfit realistis (gelap, natural — bukan neon). */
const OUTFIT_COLORS: Record<
  OutfitId,
  { top: number; bottom: number; accent: number; shoes: number }
> = {
  formal: { top: 0x1f2937, bottom: 0x1f2937, accent: 0xf5f5f4, shoes: 0x111111 },
  training: { top: 0x14532d, bottom: 0x1c1917, accent: 0x166534, shoes: 0x1c1917 },
  tracksuit: { top: 0x1e3a2f, bottom: 0x1e3a2f, accent: 0x4ade80, shoes: 0xf5f5f4 },
  polo: { top: 0x365314, bottom: 0x44403c, accent: 0x365314, shoes: 0x292524 },
  matchday: { top: 0x0f172a, bottom: 0x0f172a, accent: 0x16a34a, shoes: 0x111111 },
  winter: { top: 0x292524, bottom: 0x1c1917, accent: 0x7f1d1d, shoes: 0x111111 },
};

export const SKIN_TONES = [
  { label: "Terang", value: "#e8c39e" },
  { label: "Sawo Matang", value: "#c98f5f" },
  { label: "Cokelat", value: "#9c6b43" },
  { label: "Cokelat Tua", value: "#6f4526" },
  { label: "Gelap", value: "#4a2c17" },
];

export const HAIR_STYLES = ["Pendek", "Buzz", "Panjang", "Botak"];
export const HAIR_COLORS = [
  { label: "Hitam", value: "#171412" },
  { label: "Cokelat Tua", value: "#3b2a1e" },
  { label: "Cokelat", value: "#6b4a2f" },
  { label: "Pirang Tua", value: "#8a6d3b" },
  { label: "Abu-abu", value: "#6b7280" },
  { label: "Putih", value: "#d6d3d1" },
];

interface CoachAvatarProps {
  manager: Pick<
    Manager,
    "skinTone" | "hairStyle" | "hairColor" | "outfit" | "heightCm" | "build"
  >;
  /** Bila tidak diisi, dibaca dari localStorage (coachline:graphics-quality). */
  quality?: AvatarQuality;
  className?: string;
}

const BUILD_WIDTH: Record<Manager["build"], number> = {
  Kurus: 0.88,
  "Rata-rata": 1,
  Atletis: 1.08,
  Besar: 1.22,
};

export default function CoachAvatar({
  manager,
  quality,
  className,
}: CoachAvatarProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const managerRef = useRef(manager);
  const qualityRef = useRef<AvatarQuality>(
    quality ?? getGraphicsQuality(),
  );
  const [ready, setReady] = useState(false);
  managerRef.current = manager;
  qualityRef.current = quality ?? getGraphicsQuality();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mount = mountRef.current;
    if (!mount) return;

    let disposed = false;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;

    const build = async () => {
      const THREE = await import("three");
      if (disposed || !mount) return;

      const q = qualityRef.current;
      const width = mount.clientWidth || 320;
      const height = mount.clientHeight || 420;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0f0d);

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(0, 1.55, 3.4);
      camera.lookAt(0, 1.05, 0);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      const r = renderer;
      const pixelRatio =
        q === "ultra"
          ? Math.min(window.devicePixelRatio, 2)
          : q === "high"
            ? Math.min(window.devicePixelRatio, 1.5)
            : q === "medium"
              ? 1.25
              : 1;
      r.setPixelRatio(pixelRatio);
      r.setSize(width, height);
      r.shadowMap.enabled = q === "ultra" || q === "high";
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.domElement.style.display = "block";
      r.domElement.style.width = "100%";
      r.domElement.style.height = "100%";
      mount.appendChild(r.domElement);

      // --- Pencahayaan natural (tanpa warna neon) ---
      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x2a2118, 0.7);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff2e0, 1.6);
      key.position.set(2.5, 4, 3);
      key.castShadow = r.shadowMap.enabled;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xcfe4ff, 0.5);
      fill.position.set(-3, 2, 2);
      scene.add(fill);
      const rim = new THREE.DirectionalLight(0xffffff, 0.35);
      rim.position.set(0, 3, -3);
      scene.add(rim);

      // Lantai studio gelap
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.6, 48),
        new THREE.MeshStandardMaterial({ color: 0x171f1b, roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      const avatar = new THREE.Group();
      scene.add(avatar);

      const m = managerRef.current;
      const heightScale = m.heightCm / 178;
      const widthScale = BUILD_WIDTH[m.build] ?? 1;
      const highDetail = q === "ultra" || q === "high";
      const seg = highDetail ? 32 : 16;

      const skin = new THREE.MeshStandardMaterial({
        color: new THREE.Color(m.skinTone),
        roughness: 0.62,
        metalness: 0.02,
      });
      const hairMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(m.hairColor),
        roughness: 0.85,
        metalness: 0,
      });
      const outfit = OUTFIT_COLORS[m.outfit];
      const topMat = new THREE.MeshStandardMaterial({
        color: outfit.top,
        roughness: 0.82,
        metalness: 0.02,
      });
      const bottomMat = new THREE.MeshStandardMaterial({
        color: outfit.bottom,
        roughness: 0.85,
        metalness: 0.02,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: outfit.accent,
        roughness: 0.7,
        metalness: 0.02,
      });
      const shoeMat = new THREE.MeshStandardMaterial({
        color: outfit.shoes,
        roughness: 0.45,
        metalness: 0.15,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.5,
      });

      const add = (mesh: THREE.Mesh, x = 0, y = 0, z = 0) => {
        mesh.position.set(x, y, z);
        mesh.castShadow = r.shadowMap.enabled;
        mesh.receiveShadow = false;
        avatar.add(mesh);
        return mesh;
      };

      // --- Kaki & sepatu ---
      for (const side of [-1, 1]) {
        const leg = add(
          new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.78, seg), bottomMat),
          side * 0.11,
          0.47,
          0,
        );
        leg.scale.x = widthScale;
        leg.scale.z = widthScale;
        const shoe = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.28), shoeMat),
          side * 0.11,
          0.035,
          0.05,
        );
        shoe.scale.x = widthScale;
      }

      // --- Tubuh (torso proporsional) ---
      const torso = add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.62, seg), topMat),
        0,
        1.17,
        0,
      );
      torso.scale.x = widthScale;
      torso.scale.z = widthScale * 0.82;
      // Bahu membulat
      const shoulders = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.21, seg, Math.max(12, seg / 2)), topMat),
        0,
        1.46,
        0,
      );
      shoulders.scale.set(widthScale, 0.55, widthScale * 0.82);

      // Kemeja / aksen outfit di dada
      if (m.outfit === "formal" || m.outfit === "matchday") {
        const shirt = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.02), accentMat),
          0,
          1.36,
          0.185 * widthScale,
        );
        shirt.rotation.x = -0.06;
        if (m.outfit === "formal") {
          const tie = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.015), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.6 })),
            0,
            1.3,
            0.2 * widthScale,
          );
          tie.rotation.x = -0.06;
        }
      }
      if (m.outfit === "tracksuit" || m.outfit === "winter") {
        const stripe = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.55, 0.02), accentMat),
          0.2 * widthScale,
          1.17,
          0.1,
        );
        stripe.rotation.y = 0.5;
      }
      if (m.outfit === "winter") {
        const scarf = add(
          new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 12, seg), accentMat),
          0,
          1.52,
          0,
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.scale.x = widthScale;
      }

      // --- Lengan ---
      for (const side of [-1, 1]) {
        const arm = add(
          new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.6, seg), topMat),
          side * 0.26 * widthScale,
          1.18,
          0,
        );
        arm.rotation.z = side * 0.1;
        const hand = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.05, seg, 12), skin),
          side * 0.29 * widthScale,
          0.86,
          0,
        );
        hand.scale.set(1, 1.25, 0.9);
      }

      // --- Leher & kepala ---
      const neck = add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, seg), skin),
        0,
        1.53,
        0,
      );
      neck.scale.x = widthScale;

      const head = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.115, seg, seg), skin),
        0,
        1.68,
        0,
      );
      head.scale.set(0.92, 1.08, 0.96);
      // Rahang halus
      const jaw = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.085, seg, 16), skin),
        0,
        1.62,
        0.02,
      );
      jaw.scale.set(0.9, 0.75, 0.9);
      // Hidung
      const nose = add(
        new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 12), skin),
        0,
        1.66,
        0.115,
      );
      nose.rotation.x = Math.PI / 2.4;
      // Mata (gelap, natural) + alis
      for (const side of [-1, 1]) {
        const eye = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 12), darkMat),
          side * 0.042,
          1.7,
          0.105,
        );
        eye.scale.set(1, 1.2, 0.5);
        const brow = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.008, 0.01), hairMat),
          side * 0.042,
          1.725,
          0.108,
        );
        brow.rotation.z = side * -0.08;
        const ear = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), skin),
          side * 0.108,
          1.68,
          0,
        );
        ear.scale.set(0.5, 1, 0.8);
      }
      // Mulut tipis
      const mouth = add(
        new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.006, 0.008), new THREE.MeshStandardMaterial({ color: 0x7c3f2a, roughness: 0.7 })),
        0,
        1.615,
        0.108,
      );

      // --- Rambut ---
      if (m.hairStyle === "Pendek") {
        const hair = add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.118, seg, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
            hairMat,
          ),
          0,
          1.695,
          -0.005,
        );
        hair.scale.set(0.94, 1.02, 0.98);
      } else if (m.hairStyle === "Buzz") {
        const hair = add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.117, seg, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
            hairMat,
          ),
          0,
          1.69,
          -0.004,
        );
        hair.scale.set(0.93, 1.05, 0.97);
      } else if (m.hairStyle === "Panjang") {
        const hair = add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.12, seg, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
            hairMat,
          ),
          0,
          1.69,
          -0.01,
        );
        hair.scale.set(0.95, 1.05, 1);
        const back = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), hairMat),
          0,
          1.6,
          -0.1,
        );
        back.rotation.x = 0.15;
      }
      // "Botak": tanpa rambut — kulit kepala terlihat.

      avatar.scale.set(1, heightScale, 1);
      avatar.position.y = 0;

      // --- Drag untuk memutar ---
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let rotY = 0;
      let rotX = 0;
      const canvas = r.domElement;
      const onDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!dragging) return;
        rotY += (e.clientX - lastX) * 0.008;
        rotX = Math.max(-0.25, Math.min(0.25, rotX + (e.clientY - lastY) * 0.004));
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const onUp = () => {
        dragging = false;
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.style.cursor = "grab";
      canvas.style.touchAction = "none";

      const onResize = () => {
        if (!mount) return;
        const w = mount.clientWidth || 320;
        const h = mount.clientHeight || 420;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        r.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      const animate = () => {
        if (disposed) return;
        raf = requestAnimationFrame(animate);
        if (!dragging) rotY += 0.0015;
        avatar.rotation.y = rotY;
        avatar.rotation.x = rotX;
        r.render(scene, camera);
      };
      animate();
      setReady(true);

      return () => {
        window.removeEventListener("resize", onResize);
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerup", onUp);
      };
    };

    let cleanupFn: (() => void) | undefined;
    build().then((fn) => {
      cleanupFn = fn;
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanupFn?.();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
      }
    };
    // Rebuild saat outfit/penampilan/kualitas berubah — props dibaca via ref
    // agar effect tidak berputar; key dari parent memaksa rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager.outfit, manager.skinTone, manager.hairStyle, manager.hairColor, manager.heightCm, manager.build, quality]);

  return (
    <div className={className}>
      <div
        ref={mountRef}
        className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a0f0d]"
        role="img"
        aria-label="Pratinjau avatar pelatih 3D"
      >
        {!ready && (
          <div className="flex h-full items-center justify-center text-sm text-zinc-400">
            Memuat avatar 3D…
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-zinc-500">
        Seret avatar untuk memutar · Avatar prosedural realistis (bukan foto asli)
      </p>
    </div>
  );
}
