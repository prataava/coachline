// COACHLINE — LoadingScreen (Phase 3, game shell).
// Loading screen ala game: logo + progress bar + tips, dipakai saat
// boot / transisi antar layar. Presentasional; progres dikendalikan parent.
"use client";

export interface LoadingScreenProps {
  /** Progres 0..100. Bila tidak diisi, bar berjalan indeterminate. */
  progress?: number;
  /** Teks di bawah bar (mis. "Memuat database liga…"). */
  label?: string;
  /** Tips sepak bola yang ditampilkan bergantian oleh parent. */
  tip?: string;
}

const CLAMP = (n: number) => Math.min(100, Math.max(0, n));

export function CoachlineMark({ size = 72 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      role="img"
      aria-label="COACHLINE"
      className="cl-mark"
    >
      <defs>
        <linearGradient id="clm-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#101e17" />
          <stop offset="0.55" stop-color="#0d1411" />
          <stop offset="1" stop-color="#060a08" />
        </linearGradient>
        <pattern id="clm-stripes" width="172" height="512" patternUnits="userSpaceOnUse">
          <rect width="86" height="512" fill="#ffffff" fillOpacity="0.035" />
        </pattern>
        <radialGradient id="clm-glow" cx="0.06" cy="-0.04" r="0.32">
          <stop offset="0" stop-color="#fff8d6" stopOpacity="0.16" />
          <stop offset="1" stop-color="#fff8d6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="clm-ball" cx="0.38" cy="0.32" r="0.85">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="0.55" stop-color="#eef4ee" />
          <stop offset="1" stop-color="#b9cdbd" />
        </radialGradient>
        <filter id="clm-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#clm-bg)" />
      <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#clm-stripes)" />
      <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#clm-glow)" />
      <rect x="34" y="34" width="444" height="444" rx="18" fill="none" stroke="#f2f7f3" strokeOpacity="0.6" strokeWidth="10" />
      <line x1="256" y1="34" x2="256" y2="478" stroke="#f2f7f3" strokeOpacity="0.6" strokeWidth="10" />
      <path d="M 356 178 A 104 104 0 1 0 356 334" fill="none" stroke="#4ade80" strokeWidth="16" strokeLinecap="round" />
      <circle cx="104" cy="256" r="10" fill="#f2f7f3" fillOpacity="0.6" />
      <circle cx="408" cy="256" r="10" fill="#f2f7f3" fillOpacity="0.6" />
      <ellipse cx="262" cy="330" rx="82" ry="26" fill="#000000" fillOpacity="0.4" filter="url(#clm-soft)" />
      <circle cx="256" cy="256" r="86" fill="url(#clm-ball)" />
      <circle cx="256" cy="256" r="86" fill="none" stroke="#0c612c" strokeOpacity="0.4" strokeWidth="4" />
      <polygon points="256,216 294,244 279,290 233,290 218,244" fill="#0c612c" />
      <g stroke="#0c612c" strokeWidth="7" strokeLinecap="round">
        <line x1="256" y1="216" x2="256" y2="176" />
        <line x1="294" y1="244" x2="330" y2="228" />
        <line x1="279" y1="290" x2="300" y2="326" />
        <line x1="233" y1="290" x2="212" y2="326" />
        <line x1="218" y1="244" x2="182" y2="228" />
      </g>
      <ellipse cx="222" cy="214" rx="26" ry="18" fill="#ffffff" fillOpacity="0.55" filter="url(#clm-soft)" />
    </svg>
  );
}

export default function LoadingScreen({ progress, label, tip }: LoadingScreenProps) {
  const pct = progress === undefined ? undefined : CLAMP(progress);
  return (
    <div data-testid="loading-screen" className="cl-loading-screen" role="status" aria-live="polite">
      <div className="cl-loading-inner">
        <CoachlineMark size={88} />
        <div className="cl-loading-title">COACHLINE</div>
        <div className="cl-loading-subtitle">Real Football Manager</div>
        <div
          className="cl-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={label ?? "Memuat game"}
        >
          <div
            className={`cl-progress-fill${pct === undefined ? " cl-progress-indeterminate" : ""}`}
            style={pct === undefined ? undefined : { width: `${pct}%` }}
          />
        </div>
        <div className="cl-loading-label">
          {label ?? "Memuat game…"}
          {pct !== undefined ? ` ${pct}%` : ""}
        </div>
        {tip ? <div className="cl-loading-tip">TIP — {tip}</div> : null}
      </div>
    </div>
  );
}
