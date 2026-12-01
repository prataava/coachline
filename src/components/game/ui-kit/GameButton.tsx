// COACHLINE shared UI kit — GameButton.
// Tombol game. "primary" = gradasi magenta/pink ala tombol Continue FM26/27;
// "accent" = ungu (tab/aksi sekunder); "ghost" = garis tipis; "gold" = emas
// (Legends); "danger" = merah. Render <button> (atau <a> bila href diisi).
// Usage:
//   <GameButton variant="primary" size="lg" onClick={start}>Lanjutkan »</GameButton>
"use client";

import React from "react";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type GameButtonVariant = "primary" | "accent" | "ghost" | "danger" | "gold";
export type GameButtonSize = "sm" | "md" | "lg";

export function GameButton({
  variant = "primary",
  size = "md",
  href,
  children,
  ...rest
}: {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  href?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = `gk-btn gk-btn-${variant}${size === "sm" ? " gk-btn-sm" : ""}${size === "lg" ? " gk-btn-lg" : ""}`;
  if (href) {
    const { onClick, ...anchorRest } = rest as ButtonHTMLAttributes<HTMLButtonElement> & {
      onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
    };
    return (
      <a href={href} className={cls} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}
