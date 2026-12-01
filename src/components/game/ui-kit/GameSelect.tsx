// COACHLINE shared UI kit — GameSelect.
// Dropdown custom pengganti <select> bawaan browser (kontrol browser bawaan
// DILARANG di layar game — lihat REFERENCE-MAP.md).
// Usage:
//   <GameSelect label="Formasi" options={[{value:"4-4-2",label:"4-4-2"}]}
//     value={formation} onChange={setFormation} />
"use client";

import React from "react";

import { useEffect, useId, useRef, useState } from "react";

export interface GameSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export function GameSelect({
  options,
  value,
  onChange,
  label,
  placeholder = "Pilih…",
  disabled = false,
  testId,
}: {
  options: GameSelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<number>(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open ]);

  const enabled = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled);

  function move(delta: number) {
    if (enabled.length === 0) return;
    setHighlighted((prev) => {
      const idx = enabled.findIndex(({ i }) => i === prev);
      const next = idx < 0 ? 0 : (idx + delta + enabled.length) % enabled.length;
      return enabled[next].i;
    });
  }

  function choose(i: number) {
    const opt = options[i];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  }

  return (
    <div className="gk-select" ref={rootRef}>
      {label ? (
        <span id={`${listId}-label`} className="mb-1 block text-xs font-bold text-[var(--cl-text-2,#a7b8ad)]">
          {label}
        </span>
      ) : null}
      <button
        type="button"
        className="gk-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={label ? `${listId}-label` : undefined}
        disabled={disabled}
        data-testid={testId}
        onClick={() => {
          setOpen((v) => !v);
          setHighlighted(selected ? options.indexOf(selected) : -1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) setOpen(true);
            move(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) setOpen(true);
            move(-1);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open && highlighted >= 0) choose(highlighted);
            else setOpen(true);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      >
        <span>{selected ? selected.label : placeholder}</span>
        <span className="gk-select-chevron" aria-hidden="true">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <ul className="gk-select-list" role="listbox" id={listId} aria-label={label ?? "Pilihan"}>
          {options.map((opt, i) => (
            <li
              key={opt.value}
              role="option"
              id={`${listId}-opt-${i}`}
              aria-selected={opt.value === value}
              aria-disabled={opt.disabled || undefined}
              data-highlighted={highlighted === i}
              data-disabled={opt.disabled || undefined}
              className="gk-select-option"
              onMouseEnter={() => setHighlighted(i)}
              onClick={() => choose(i)}
            >
              {opt.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
