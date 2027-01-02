"use client";

import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";
import type { PhaseAction } from "@/lib/useActionHandler";

export function ActionList({
  actions,
  onSelect,
  disabled = false,
  pendingActionId = null,
  idPrefix = "action",
}: {
  actions: PhaseAction[];
  onSelect: (action: PhaseAction) => void;
  disabled?: boolean;
  pendingActionId?: string | null;
  idPrefix?: string;
}) {
  if (actions.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 pb-6">
      {actions.map((action) => {
        const t = THEME_MAP[action.theme] ?? DEFAULT_THEME;
        const isLoadingThis = pendingActionId === action.id;
        return (
          <button
            key={action.id}
            id={`${idPrefix}-${action.id}`}
            type="button"
            onClick={() => onSelect(action)}
            disabled={disabled}
            aria-busy={isLoadingThis}
            className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl px-4 py-4 transition-all duration-200 active:scale-[0.98] disabled:opacity-60"
            style={{
              background: t.bg,
              boxShadow: `0 4px 20px -4px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.8)`,
              border: `1.5px solid ${t.color}22`,
            }}
          >
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-110 group-active:scale-90"
              style={{ background: `${t.color}18`, border: `1.5px solid ${t.color}30` }}
            >
              {action.emoji}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-[15px] font-black tracking-tight text-slate-800">{action.label}</p>
              <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{action.description}</p>
            </div>
            {isLoadingThis ? (
              <span
                aria-hidden="true"
                className="material-symbols-outlined animate-spin text-[20px] shrink-0"
                style={{ color: t.color }}
              >
                progress_activity
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[20px] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                style={{ color: `${t.color}99` }}
              >
                chevron_right
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CoreActionGrid({
  actions,
  onSelect,
  disabled = false,
  pendingActionId = null,
  idPrefix = "core",
}: {
  actions: PhaseAction[];
  onSelect: (action: PhaseAction) => void;
  disabled?: boolean;
  pendingActionId?: string | null;
  idPrefix?: string;
}) {
  if (actions.length === 0) return null;

  const cols = actions.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3";
  return (
    <div className={`grid ${cols} gap-3`}>
      {actions.map((action) => {
        const t = THEME_MAP[action.theme] ?? DEFAULT_THEME;
        const isDanger = action.theme === "red";
        const isLoadingThis = pendingActionId === action.id;
        return (
          <button
            key={action.id}
            id={`${idPrefix}-${action.id}`}
            type="button"
            onClick={() => onSelect(action)}
            disabled={disabled}
            aria-busy={isLoadingThis}
            className="group flex aspect-square flex-col items-center justify-center gap-2.5 rounded-3xl p-3 transition-all duration-200 active:scale-[0.94] disabled:opacity-50"
            style={{
              background: t.bg,
              boxShadow: `0 4px 16px -4px ${t.glow}, inset 1px 1px 0 rgba(255,255,255,0.8)`,
              border: `1.5px solid ${t.color}28`,
            }}
          >
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-110 group-active:scale-90"
              style={{ background: `${t.color}18`, border: `1.5px solid ${t.color}30` }}
            >
              {isLoadingThis ? (
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined animate-spin text-[22px]"
                  style={{ color: t.color }}
                >
                  progress_activity
                </span>
              ) : (
                action.emoji
              )}
            </div>
            <span
              className="text-center text-[10px] font-black uppercase leading-tight tracking-wide"
              style={{ color: isDanger ? t.color : "#334155" }}
            >
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
