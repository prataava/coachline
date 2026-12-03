// COACHLINE — CoachAvatar (Impl-2, Wave B1-C rebuild).
// Avatar pelatih 3D PROSEDURAL (tanpa foto asli — tidak ada foto berlisensi
// yang dipakai di creator ini). Wajah dibangun dari geometri: mata dengan
// sklera + iris + highlight, alis, hidung (bridge + ujung + lubang hidung),
// bibir, telinga, rambut dengan hairline depan; jas dengan kerah, kemeja,
// dasi, kerah jas (lapel), saku; tangan dengan telapak + jari + ibu jari.
// Satu sumber cahaya utama (key directional hangat) + fill/rim lembut;
// alas studio berupa podium bergradasi + bayangan kontak lembut, BUKAN
// elips abu-abu keras. Wajah dijaga menghadap kamera (goyang idle kecil,
// bukan putaran penuh) agar pratinjau tidak tertangkap dari belakang.
// Aman di SSR: Three.js hanya diimpor di dalam useEffect (guard typeof window).
// Label jujur: TIDAK diklaim "realistis" — ini render prosedural.
"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE from "three";
import type { Manager, OutfitId } from "@/lib/data/types";
import { getGraphicsQuality } from "@/lib/store/career-store";

export type AvatarQuality = "ultra" | "high" | "medium" | "low";

/** Framing: "full" = seluruh badan (wizard/creator), "bust" = kepala-bahu (touchline). */
export type AvatarFraming = "full" | "bust";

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

/** Warna outfit (gelap, natural — bukan neon). */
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
    | "skinTone"
    | "hairStyle"
    | "hairColor"
    | "outfit"
    | "heightCm"
    | "build"
    | "avatarPhoto"
  >;
  /** Bila tidak diisi, dibaca dari localStorage (coachline:graphics-quality). */
  quality?: AvatarQuality;
  className?: string;
  /** "full" (default) atau "bust" (kepala-bahu, untuk touchline). */
  framing?: AvatarFraming;
  /** Tampilkan keterangan di bawah avatar (default true). */
  showCaption?: boolean;
  /** Goyang idle + drag putar (default true). */
  interactive?: boolean;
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
  framing = "full",
  showCaption = true,
  interactive = true,
}: CoachAvatarProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const managerRef = useRef(manager);
  const qualityRef = useRef<AvatarQuality>(
    quality ?? getGraphicsQuality(),
  );
  const framingRef = useRef<AvatarFraming>(framing);
  const interactiveRef = useRef(interactive);
  const [ready, setReady] = useState(false);
  managerRef.current = manager;
  qualityRef.current = quality ?? getGraphicsQuality();
  framingRef.current = framing;
  interactiveRef.current = interactive;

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
      const bust = framingRef.current === "bust";
      const width = mount.clientWidth || 320;
      const height = mount.clientHeight || 420;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0f0d);

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      if (bust) {
        camera.position.set(0, 1.5, 1.9);
        camera.lookAt(0, 1.33, 0);
      } else {
        camera.position.set(0, 1.55, 3.4);
        camera.lookAt(0, 1.05, 0);
      }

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
      // Nada filmik (ACES): sorotan tidak gosong, bayangan tidak hitam
      // pekat — kulit terbaca lebih lembut, bukan plastik mengkilap.
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.08;
      r.shadowMap.enabled = q === "ultra" || q === "high";
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.domElement.style.display = "block";
      r.domElement.style.width = "100%";
      r.domElement.style.height = "100%";
      mount.appendChild(r.domElement);

      // --- Pencahayaan: SATU sumber utama (key hangat) + fill/rim lembut ---
      // Ambient diturunkan (dulu 0.5 — wajah terasa "tercuci" datar); rim
      // dinaikkan supaya kepala terpisah dari latar gelap; key sedikit
      // lebih kuat + fill naik agar sisi bayangan tidak hitam pekat.
      scene.add(new THREE.AmbientLight(0xffffff, 0.32));
      const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x2a2118, 0.5);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff2e0, 2.1);
      key.position.set(2.5, 4, 3);
      key.castShadow = r.shadowMap.enabled;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -1.5;
      key.shadow.camera.right = 1.5;
      key.shadow.camera.top = 2.5;
      key.shadow.camera.bottom = -0.5;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xcfe4ff, 0.6);
      fill.position.set(-3, 2, 2);
      scene.add(fill);
      const rim = new THREE.DirectionalLight(0xffffff, 0.9);
      rim.position.set(0, 3, -3);
      scene.add(rim);

      // --- Latar studio: gradasi vertikal lembut di belakang avatar ---
      const bgCanvas = document.createElement("canvas");
      bgCanvas.width = 4;
      bgCanvas.height = 512;
      const bgCtx = bgCanvas.getContext("2d");
      if (bgCtx) {
        const g = bgCtx.createLinearGradient(0, 0, 0, 512);
        g.addColorStop(0, "#1c2822");
        g.addColorStop(0.55, "#111a15");
        g.addColorStop(1, "#0a0f0d");
        bgCtx.fillStyle = g;
        bgCtx.fillRect(0, 0, 4, 512);
      }
      const backdrop = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 6),
        new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(bgCanvas),
        }),
      );
      backdrop.position.set(0, 2.2, -2.2);
      scene.add(backdrop);

      // --- Lantai: bidang gelap sewarna latar (tanpa tepi elips keras) ---
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 12),
        new THREE.MeshStandardMaterial({ color: 0x0c1210, roughness: 0.95 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.001;
      floor.receiveShadow = true;
      scene.add(floor);

      // Tekstur radial untuk podium lembut + bayangan kontak (tepi memudar).
      const radialTexture = (inner: string, outer: string) => {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext("2d");
        if (ctx) {
          const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
          g.addColorStop(0, inner);
          g.addColorStop(0.7, inner);
          g.addColorStop(1, outer);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 256, 256);
        }
        return new THREE.CanvasTexture(c);
      };

      if (!bust) {
        // Podium studio bertepi lembut (bukan elips abu-abu).
        const podium = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5, 1.5),
          new THREE.MeshBasicMaterial({
            map: radialTexture(
              "rgba(46,62,54,0.95)",
              "rgba(46,62,54,0)",
            ),
            transparent: true,
            depthWrite: false,
          }),
        );
        podium.rotation.x = -Math.PI / 2;
        podium.position.y = 0.002;
        scene.add(podium);
        // Bayangan kontak lembut di bawah kaki.
        const contact = new THREE.Mesh(
          new THREE.PlaneGeometry(0.85, 0.45),
          new THREE.MeshBasicMaterial({
            map: radialTexture("rgba(0,0,0,0.55)", "rgba(0,0,0,0)"),
            transparent: true,
            depthWrite: false,
          }),
        );
        contact.rotation.x = -Math.PI / 2;
        contact.position.y = 0.004;
        scene.add(contact);
      }

      const avatar = new THREE.Group();
      scene.add(avatar);

      const m = managerRef.current;
      const heightScale = m.heightCm / 178;
      const widthScale = BUILD_WIDTH[m.build] ?? 1;
      const highDetail = q === "ultra" || q === "high";
      // Segmen lebih rapat (dulu 16 di medium/low — permukaan bola
      // berfaset, sumber kesan "kotak-kotak"). 24 sudah halus untuk satu
      // avatar; 48 untuk kualitas tinggi.
      const seg = highDetail ? 48 : 24;

      const skinColor = new THREE.Color(m.skinTone);
      // Kulit physical + clearcoat tipis: kilau lembut seperti kulit
      // sungguhan di bawah lampu stadion, bukan plastik matte datar.
      const skin = new THREE.MeshPhysicalMaterial({
        color: skinColor,
        roughness: 0.55,
        metalness: 0.02,
        clearcoat: 0.22,
        clearcoatRoughness: 0.6,
      });
      // Kulit sedikit lebih gelap untuk bayangan wajah (hidung, telinga).
      const skinShade = new THREE.MeshPhysicalMaterial({
        color: skinColor.clone().multiplyScalar(0.82),
        roughness: 0.6,
        metalness: 0.02,
        clearcoat: 0.15,
        clearcoatRoughness: 0.65,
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
      const lapelMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(outfit.top).multiplyScalar(0.62),
        roughness: 0.78,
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
        roughness: 0.4,
        metalness: 0.18,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.5,
      });
      const lipMat = new THREE.MeshStandardMaterial({
        color: 0x8a4a38,
        roughness: 0.65,
      });
      const tieMat = new THREE.MeshStandardMaterial({
        color: m.outfit === "matchday" ? 0x14532d : 0x7f1d1d,
        roughness: 0.55,
      });

      const add = (mesh: THREE.Mesh, x = 0, y = 0, z = 0) => {
        mesh.position.set(x, y, z);
        mesh.castShadow = r.shadowMap.enabled;
        mesh.receiveShadow = false;
        avatar.add(mesh);
        return mesh;
      };

      // --- Kaki & sepatu (full-body saja) ---
      if (!bust) {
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
            new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.26), shoeMat),
            side * 0.11,
            0.04,
            0.04,
          );
          shoe.scale.x = widthScale;
          const toe = add(
            new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), shoeMat),
            side * 0.11,
            0.035,
            0.16,
          );
          toe.scale.set(widthScale, 0.55, 1.05);
          const sole = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.3), darkMat),
            side * 0.11,
            0.009,
            0.05,
          );
          sole.scale.x = widthScale;
        }
      }

      // --- Tubuh (torso proporsional, ~1:7,5 kepala-badan) ---
      const torso = add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.195, 0.62, seg), topMat),
        0,
        1.17,
        0,
      );
      torso.scale.x = widthScale;
      torso.scale.z = widthScale * 0.82;
      // Bahu membulat
      const shoulders = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.215, seg, Math.max(12, seg / 2)), topMat),
        0,
        1.46,
        0,
      );
      shoulders.scale.set(widthScale, 0.55, widthScale * 0.82);

      // --- Kemeja / dasi / kerah jas (formal & matchday) ---
      if (m.outfit === "formal" || m.outfit === "matchday") {
        // Kemeja segitiga di balik kerah jas (ShapeGeometry, bukan kotak datar).
        const shirtShape = new THREE.Shape();
        shirtShape.moveTo(-0.055, 0);
        shirtShape.lineTo(0.055, 0);
        shirtShape.lineTo(0.012, -0.26);
        shirtShape.lineTo(-0.012, -0.26);
        shirtShape.closePath();
        const shirt = new THREE.Mesh(
          new THREE.ShapeGeometry(shirtShape),
          new THREE.MeshBasicMaterial({ color: outfit.accent, side: THREE.DoubleSide }),
        );
        shirt.position.set(0, 1.47, 0.178 * widthScale);
        shirt.rotation.x = -0.05;
        avatar.add(shirt);
        // Kerah kemeja: dua sayap putih miring.
        for (const side of [-1, 1]) {
          const collar = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.028, 0.012), accentMat),
            side * 0.038,
            1.475,
            0.185 * widthScale,
          );
          collar.rotation.z = side * -0.45;
          collar.rotation.x = -0.08;
        }
        if (m.outfit === "formal") {
          // Simpul dasi + bilah dasi.
          const knot = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.02), tieMat),
            0,
            1.44,
            0.19 * widthScale,
          );
          knot.rotation.x = -0.06;
          const tie = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.24, 0.014), tieMat),
            0,
            1.3,
            0.192 * widthScale,
          );
          tie.rotation.x = -0.05;
          // Saku dada + sapu tangan.
          const pocket = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.012), accentMat),
            -0.125 * widthScale,
            1.315,
            0.185 * widthScale,
          );
          pocket.rotation.x = -0.05;
          // Kancing jas.
          for (const y of [1.2, 1.1]) {
            add(
              new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 10), darkMat),
              0,
              y,
              0.198 * widthScale,
            );
          }
        }
        // Kerah jas (lapel): dua panel miring membentuk V.
        for (const side of [-1, 1]) {
          const lapel = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.34, 0.014), lapelMat),
            side * 0.062 * widthScale,
            1.31,
            0.186 * widthScale,
          );
          lapel.rotation.z = side * 0.3;
          lapel.rotation.x = -0.05;
        }
      }
      if (m.outfit === "tracksuit" || m.outfit === "winter") {
        // Ritsleting jaket.
        const zip = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.55, 0.012), accentMat),
          0,
          1.17,
          0.19 * widthScale,
        );
        zip.rotation.x = -0.04;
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
      if (m.outfit === "polo" || m.outfit === "training") {
        // Kerah polo + kancing.
        for (const side of [-1, 1]) {
          const collar = add(
            new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.012), lapelMat),
            side * 0.035,
            1.475,
            0.182 * widthScale,
          );
          collar.rotation.z = side * -0.4;
        }
        const placket = add(
          new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.012), accentMat),
          0,
          1.4,
          0.188 * widthScale,
        );
        placket.rotation.x = -0.05;
      }

      // --- Lengan + tangan (telapak + 4 jari + ibu jari) — full-body saja;
      // framing bust (kepala-bahu) tidak menampilkan lengan/tangan.
      if (!bust) for (const side of [-1, 1]) {
        const arm = add(
          new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.6, seg), topMat),
          side * 0.26 * widthScale,
          1.18,
          0,
        );
        arm.rotation.z = side * 0.1;
        const handX = side * 0.295 * widthScale;
        const hand = new THREE.Group();
        hand.position.set(handX, 0.86, 0.01);
        avatar.add(hand);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), skin);
        palm.scale.set(0.85, 1.15, 0.55);
        palm.castShadow = r.shadowMap.enabled;
        hand.add(palm);
        // Empat jari, sedikit menekuk ke depan.
        for (let i = 0; i < 4; i++) {
          const finger = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.0085, 0.032, 4, 10),
            skin,
          );
          finger.position.set((i - 1.5) * 0.018, -0.058, 0.004);
          finger.rotation.x = 0.28;
          finger.castShadow = r.shadowMap.enabled;
          hand.add(finger);
        }
        // Ibu jari di sisi dalam telapak.
        const thumb = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.009, 0.026, 4, 10),
          skin,
        );
        thumb.position.set(-side * 0.042, -0.02, 0.014);
        thumb.rotation.z = side * 0.7;
        thumb.rotation.x = 0.3;
        thumb.castShadow = r.shadowMap.enabled;
        hand.add(thumb);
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
      // Rahang + dagu halus.
      const jaw = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.085, seg, 16), skin),
        0,
        1.62,
        0.02,
      );
      jaw.scale.set(0.9, 0.75, 0.9);
      const chin = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), skin),
        0,
        1.585,
        0.075,
      );
      chin.scale.set(1.1, 0.7, 0.8);

      // --- Wajah: mata menonjol dari permukaan (sklera + iris + highlight) ---
      for (const side of [-1, 1]) {
        // Sklera putih — sengaja menonjol agar terbaca, bukan terkubur.
        const eyeWhite = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.35 })),
          side * 0.042,
          1.7,
          0.096,
        );
        eyeWhite.scale.set(1, 1.15, 0.55);
        // Iris gelap.
        const iris = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 12), new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.3 })),
          side * 0.042,
          1.7,
          0.104,
        );
        iris.scale.set(1, 1.15, 0.4);
        // Kilau cahaya kecil di iris.
        const glint = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })),
          side * 0.042 + 0.003,
          1.703,
          0.107,
        );
        glint.scale.set(1, 1, 0.5);
        // Alis: bentuk lonjong halus (dulu balok — tepi keras kotak).
        const brow = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), hairMat),
          side * 0.042,
          1.728,
          0.102,
        );
        brow.scale.set(1, 0.24, 0.3);
        brow.rotation.z = side * -0.1;
        // Telinga.
        const ear = add(
          new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), skinShade),
          side * 0.106,
          1.68,
          0,
        );
        ear.scale.set(0.5, 1, 0.8);
      }
      // Hidung: bridge lonjong halus + ujung + lubang hidung — menonjol
      // jelas dari wajah (dulu bridge balok — sumber kesan kotak).
      const noseBridge = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), skinShade),
        0,
        1.678,
        0.108,
      );
      noseBridge.scale.set(0.85, 1.9, 0.9);
      noseBridge.rotation.x = 0.18;
      const noseTip = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 12), skin),
        0,
        1.652,
        0.116,
      );
      noseTip.scale.set(1.15, 0.85, 1);
      for (const side of [-1, 1]) {
        add(
          new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), darkMat),
          side * 0.009,
          1.644,
          0.124,
        );
      }
      // Mulut: garis bibir lonjong halus + bibir bawah (dulu balok).
      const mouthLine = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 12), lipMat),
        0,
        1.618,
        0.104,
      );
      mouthLine.scale.set(1, 0.12, 0.25);
      mouthLine.rotation.z = 0.02;
      const lowerLip = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), lipMat),
        0,
        1.607,
        0.1,
      );
      lowerLip.scale.set(1.25, 0.35, 0.5);

      // --- Rambut (dengan hairline depan, bukan sekadar kubah) ---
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
        // Poni: kubah kedua dimiringkan ke depan agar hairline turun di dahi.
        const fringe = add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.119, seg, 12, 0, Math.PI * 2, 0, Math.PI * 0.38),
            hairMat,
          ),
          0,
          1.7,
          0.006,
        );
        fringe.scale.set(0.94, 1.0, 0.98);
        fringe.rotation.x = 0.22;
        for (const side of [-1, 1]) {
          const sideburn = add(
            new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.055, 10), hairMat),
            side * 0.104,
            1.665,
            0.035,
          );
          sideburn.rotation.z = side * -0.06;
        }
      } else if (m.hairStyle === "Buzz") {
        const hair = add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.116, seg, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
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
          new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), hairMat),
          0,
          1.6,
          -0.1,
        );
        back.scale.set(0.95, 1, 0.35);
        back.rotation.x = 0.15;
        for (const side of [-1, 1]) {
          const sideHair = add(
            new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), hairMat),
            side * 0.105,
            1.62,
            -0.02,
          );
          sideHair.scale.set(0.2, 1, 0.45);
          sideHair.rotation.z = side * 0.05;
        }
      }
      // "Botak": tanpa rambut — kulit kepala terlihat.

      avatar.scale.set(1, heightScale, 1);
      avatar.position.y = 0;

      // --- Interaksi: drag memutar; idle = goyang kecil, wajah tetap ke depan ---
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let rotY = 0;
      let rotX = 0;
      let lastInteract = 0;
      const canvas = r.domElement;
      const onDown = (e: PointerEvent) => {
        if (!interactiveRef.current) return;
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        lastInteract = performance.now();
        canvas.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!dragging) return;
        rotY += (e.clientX - lastX) * 0.008;
        rotX = Math.max(-0.25, Math.min(0.25, rotX + (e.clientY - lastY) * 0.004));
        lastX = e.clientX;
        lastY = e.clientY;
        lastInteract = performance.now();
      };
      const onUp = () => {
        dragging = false;
        lastInteract = performance.now();
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.style.cursor = interactiveRef.current ? "grab" : "default";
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
        const now = performance.now();
        const idleMs = now - lastInteract;
        if (!dragging && interactiveRef.current) {
          // Setelah 2,5 dtk idle, sudut drag kembali perlahan ke depan.
          if (idleMs > 2500) rotY += (0 - rotY) * 0.02;
          // Goyang idle kecil (±~6°) agar hidup tapi wajah tetap terlihat.
          const sway = Math.sin(now * 0.0006) * 0.1 * Math.min(1, idleMs / 2500);
          avatar.rotation.y = rotY + sway;
        } else {
          avatar.rotation.y = rotY;
        }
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
    // Rebuild saat outfit/penampilan/kualitas/framing berubah — props dibaca
    // via ref agar effect tidak berputar; key dari parent memaksa rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager.outfit, manager.skinTone, manager.hairStyle, manager.hairColor, manager.heightCm, manager.build, quality, framing]);

  const bust = framing === "bust";
  // Foto pelatih yang diunggah user (bila ada) menggantikan avatar 3D —
  // tanpa memuat Three.js (mount tidak dirender, effect berhenti di guard
  // `if (!mount) return`). Caption jujur: foto hanya tersimpan lokal.
  if (manager.avatarPhoto) {
    return (
      <div className={className}>
        <div
          className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a0f0d] ${bust ? "h-full" : "h-[420px]"}`}
          role="img"
          aria-label="Foto pelatih yang diunggah"
        >
          <img
            src={manager.avatarPhoto}
            alt="Foto pelatih"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: bust ? "center" : "top",
              display: "block",
            }}
          />
        </div>
        {showCaption && (
          <p className="mt-2 text-center text-xs text-zinc-500">
            Foto yang kamu unggah — hanya tersimpan di perangkat ini.
          </p>
        )}
      </div>
    );
  }
  return (
    <div className={className}>
      <div
        ref={mountRef}
        className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a0f0d] ${bust ? "h-full" : "h-[420px]"}`}
        role="img"
        aria-label="Pratinjau avatar pelatih 3D"
      >
        {!ready && (
          <div className="flex h-full items-center justify-center text-sm text-zinc-400">
            Memuat avatar 3D…
          </div>
        )}
      </div>
      {showCaption && (
        <p className="mt-2 text-center text-xs text-zinc-500">
          Seret avatar untuk memutar · Avatar 3D prosedural (bukan foto asli)
        </p>
      )}
    </div>
  );
}
