// COACHLINE shared UI kit — GameTabs.
// Tab pil ala FM (All / New / Tasks / Unread di Portal, In / Out of Possession
// di taktik). Tab aktif ungu; badge angka untuk unread/tasks.
// Usage:
//   <GameTabs tabs={[{id:"all",label:"Semua"},{id:"new",label:"Baru",badge:2}]}
//     active={tab} onChange={setTab} />
"use client";

import React from "react";

export interface GameTab {
  id: string;
  label: string;
  badge?: number;
}

export function GameTabs({
  tabs,
  active,
  onChange,
  testId,
}: {
  tabs: GameTab[];
  active: string;
  onChange: (id: string) => void;
  testId?: string;
}) {
  return (
    <div className="gk-tabs" role="tablist" aria-label="Tab" data-testid={testId}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          className="gk-tab"
          data-testid={testId ? `${testId}-${t.id}` : undefined}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.badge !== undefined && t.badge > 0 ? (
            <span className="badge" aria-label={`${t.badge} baru`}>{t.badge}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
