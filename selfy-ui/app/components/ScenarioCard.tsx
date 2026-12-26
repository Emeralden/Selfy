"use client";

import { usePopupStore } from "../store/usePopupStore";
import { useCharacterStore } from "../store/useCharacterStore";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { invalidateCharacterCaches, syncOutcomeToCache } from "@/lib/querySync";

export default function ScenarioCard() {
  const {
    message,
    title,
    icon,
    choices,
    onChoice,
    eventId,
    npcId,
    blocking,
    clearPopup,
    resolveWithScenarios,
  } = usePopupStore();
  const charId = useCharacterStore((s) => s.charId);
  const queryClient = useQueryClient();
  const cardRef = useRef<HTMLDivElement>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasChoices = choices && choices.length > 0;

  // Close on Escape (only for non-blocking popups without required choices)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(blocking && hasChoices)) {
        clearPopup();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [message, blocking, hasChoices, clearPopup]);

  useEffect(() => {
    setErrorMsg(null);
    if (!message || hasChoices) {
      setShowHint(false);
      return;
    }
    setShowHint(false);
    const t = setTimeout(() => setShowHint(true), 1_800);
    return () => clearTimeout(t);
  }, [message, hasChoices]);

  // Move focus into the modal when opened
  useEffect(() => {
    if (message && cardRef.current) {
      cardRef.current.focus();
    }
  }, [message]);

  if (!message) return null;

  const handleChoice = async (slug: string) => {
    if (submitting) return;
    if (onChoice) {
      clearPopup();
      onChoice(slug);
      return;
    }
    if (eventId) {
      const authMe = queryClient.getQueryData<{ active_character_id?: string | null }>(["authMe"]);
      const activeCharId = charId || authMe?.active_character_id || "";
      if (!activeCharId) {
        if (blocking) {
          setErrorMsg("Unable to find active character. Please refresh and try again.");
        } else {
          clearPopup();
        }
        return;
      }
      setSubmitting(true);
      setErrorMsg(null);
      try {
        const res = await apiClient.post(`/life/${activeCharId}/prompt-choice`, {
          event_id: eventId,
          choice_id: slug,
          ...(npcId ? { npc_id: npcId } : {}),
        });
        syncOutcomeToCache(queryClient, activeCharId, res.data, true);
        invalidateCharacterCaches(queryClient, activeCharId, [
          ["npcs", activeCharId],
          ["npc", activeCharId],
          ["npc-actions", activeCharId],
          ["exam-rank", activeCharId],
          ["exam-actions", activeCharId],
          ["university-standing", activeCharId],
          ["university-actions", activeCharId],
          ["intermediate-actions", activeCharId],
          ["school-actions", activeCharId],
          ["school-summary", activeCharId],
          ["preschool-actions", activeCharId],
          ["edu-stars", activeCharId],
          ["self-skills", activeCharId],
          ["lifestyle-actions", activeCharId],
          ["lifestyle-catalog", activeCharId],
          ["prison-actions", activeCharId],
          ["office-status", activeCharId],
          ["office-actions", activeCharId],
          ["participate-actions", activeCharId],
          ["participate-club", activeCharId],
          ["participate-clubs", activeCharId],
        ]);
        if (res.data?.scenarios?.length) {
          resolveWithScenarios(res.data.scenarios);
        } else if (res.data?.body) {
          resolveWithScenarios([
            {
              title: res.data.title,
              text_base: res.data.body,
              icon: res.data.icon,
              choices: [],
            },
          ]);
        } else {
          clearPopup();
        }
      } catch (err: any) {
        if (!blocking) {
          clearPopup();
        } else {
          const detail = err?.response?.data?.detail || "Action failed — please try again.";
          setErrorMsg(String(detail));
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }
    clearPopup();
  };

  const variantStyles: Record<string, string> = {
    primary:
      "bg-primary text-white shadow-[0_4px_16px_rgba(109,40,217,0.35)] hover:bg-[#5B21B6] active:scale-[0.97]",
    danger:
      "bg-rose-500 text-white shadow-[0_4px_16px_rgba(244,63,94,0.35)] hover:bg-rose-600 active:scale-[0.97]",
    muted:
      "bg-white border border-slate-200 text-on-surface-variant hover:bg-slate-50 active:scale-[0.97] shadow-sm",
  };

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center p-6"
      style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={hasChoices ? undefined : clearPopup}
    >
      <div className="absolute inset-0 bg-slate-950/30 vignette-overlay" />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scenario-card-title"
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          if (!hasChoices && !blocking) clearPopup();
        }}
        className={[
          "relative z-10 w-full max-w-sm overflow-hidden outline-none",
          "rounded-4xl border border-white/60",
          "bg-white/90 backdrop-blur-2xl",
          "shadow-[0_32px_80px_-12px_rgba(0,0,0,0.25),0_0_0_1px_rgba(255,255,255,0.5)_inset]",
          "flex flex-col",
          !hasChoices && !blocking ? "cursor-pointer" : "",
          "animate-in zoom-in-95 fade-in duration-200",
        ].join(" ")}
      >
        <div className="h-1 w-full bg-linear-to-r from-violet-500 via-primary to-purple-400 rounded-t-4xl" />

        <div className="px-6 pt-6 pb-5">
          <div className="flex justify-center mb-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl shadow-inner"
              style={{ background: "linear-gradient(135deg, #EDE9FE 0%, #DDD6FE 100%)" }}
            >
              <span
                className="material-symbols-outlined text-[28px] text-primary"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {icon}
              </span>
            </div>
          </div>

          <h3 id="scenario-card-title" className="text-center text-[22px] font-black tracking-tight text-on-surface leading-tight mb-2">
            {title}
          </h3>

          <p className="text-center text-[14px] leading-relaxed text-on-surface-variant font-medium px-1">
            {message}
          </p>
          {errorMsg && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-bold text-rose-600 border border-rose-200">
              {errorMsg}
            </p>
          )}
        </div>

        {hasChoices ? (
          <div className="px-5 pb-5 pt-0 flex flex-col gap-2.5">
            <div
              className="h-px w-full mb-1"
              style={{ background: "linear-gradient(to right, transparent, #E2E8F0, transparent)" }}
            />
            {choices.map((choice) => (
              <button
                type="button"
                key={choice.slug}
                id={`scenario-choice-${choice.slug}`}
                disabled={submitting}
                onClick={() => handleChoice(choice.slug)}
                className={[
                  "flex items-center gap-3 w-full rounded-2xl px-4 py-3",
                  "text-left text-sm font-bold tracking-tight",
                  "transition-all duration-150 disabled:opacity-60",
                  variantStyles[choice.variant ?? "muted"],
                ].join(" ")}
              >
                {choice.icon && (
                  <span
                    className="material-symbols-outlined text-[18px] shrink-0"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    {choice.icon}
                  </span>
                )}
                <span>{choice.label}</span>
                <span className="material-symbols-outlined text-[16px] ml-auto opacity-60">
                  chevron_right
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div
            className={[
              "flex justify-center pb-5 pt-0 transition-all duration-500",
              showHint ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1 pointer-events-none",
            ].join(" ")}
            aria-hidden={!showHint}
          >
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-on-surface-variant/50 select-none">
              Tap anywhere to continue
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
