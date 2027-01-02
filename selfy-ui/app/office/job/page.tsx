"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import ChoicePicker from "@/app/components/ChoicePicker";
import { ActionList } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";
import { formatINR } from "@/lib/format";
import type { OfficeStatus, TxResult } from "../careerCategories";

export default function ActiveJobPage() {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);
  const [confirmResign, setConfirmResign] = useState(false);

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: status } = useQuery<OfficeStatus>({
    queryKey: ["office-status", charId, character?.age, character?.job_title, character?.salary],
    queryFn: async () => (await apiClient.get(`/office/${charId}/status`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { data: officeActions = [], isLoading: isActionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["office-actions", charId, character?.age, status?.employed],
    queryFn: async () => (await apiClient.get(`/office/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null && !!status?.employed,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "office",
    charId,
    charAge: character?.age,
    popupIcon: "work",
    extraInvalidate: [["office-status", charId], ["office-actions", charId], ["net-worth", charId]],
  });

  const invalidateAll = () => {
    for (const key of ["character", "office-status", "office-actions", "events", "net-worth"]) {
      queryClient.invalidateQueries({ queryKey: [key, charId] });
    }
  };

  const resignMutation = useMutation<TxResult, Error, void>({
    mutationFn: async () => (await apiClient.post(`/office/${charId}/resign`)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "door_open");
      invalidateAll();
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Could not resign.", "Oops!", "error");
    },
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load your active role." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const retired = status?.retired ?? (character.age >= 61 || character.job_title === "Retired");
  const employed = status?.employed ?? (!!character.job_title && !retired);
  const currentTitle = status?.job_title ?? character.job_title ?? "Unemployed";
  const currentSalary = status?.salary ?? character.salary ?? 0;
  const stress = Number(character.game_state?.counters?.stress ?? 0);

  return (
    <>
      {pendingChoice && (
        <ChoicePicker
          action={pendingChoice}
          onPick={pickOutcome}
          onClose={dismissChoice}
          isLoading={isPending}
        />
      )}

      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />

        <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <PhaseHeader title="Active Role" icon="badge" backHref="/office" accentColor="#4F46E5" />

          {/* ── Role Hero Card (Stress + Resign live here) ── */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: employed
                ? "linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #4F46E5 100%)"
                : "linear-gradient(135deg, #334155 0%, #475569 50%, #64748B 100%)",
              boxShadow: employed
                ? "0 8px 32px -8px rgba(79,70,229,0.45)"
                : "0 8px 32px -8px rgba(51,65,85,0.35)",
            }}
          >
            <div
              className="pointer-events-none absolute -top-8 -right-8 h-36 w-36 rounded-full opacity-50"
              style={{ background: "radial-gradient(circle, rgba(199,210,254,0.35), transparent 70%)" }}
            />
            <div
              className="pointer-events-none absolute -bottom-8 -left-6 h-28 w-28 rounded-full opacity-40"
              style={{ background: "radial-gradient(circle, rgba(167,139,250,0.4), transparent 70%)" }}
            />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white"
                    style={{ background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.25)" }}
                  >
                    <span className="material-symbols-outlined text-[12px]">
                      {retired ? "elderly" : employed ? "badge" : "work_outline"}
                    </span>
                    {retired ? "Retired" : employed ? "Active Role" : "Job Hunting"}
                  </span>
                  {employed && (
                    <span
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white"
                      style={{
                        background: stress >= 70 ? "rgba(239,68,68,0.45)" : "rgba(255,255,255,0.14)",
                        border: "1px solid rgba(255,255,255,0.25)",
                      }}
                    >
                      Stress {stress}%
                    </span>
                  )}
                </div>

                <h2 className="mt-2 truncate text-[22px] font-black leading-tight tracking-tight text-white">
                  {currentTitle}
                </h2>
                <p className="mt-1 text-[13px] font-bold text-white/80">
                  {currentSalary > 0
                    ? `${formatINR(currentSalary)} / yr${retired ? " pension" : ""}`
                    : "No active salary yet"}
                </p>
              </div>

              {employed && (
                confirmResign ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resignMutation.isPending}
                      onClick={() => {
                        setConfirmResign(false);
                        resignMutation.mutate();
                      }}
                      className="rounded-2xl bg-rose-500 px-3 py-2 text-xs font-black text-white shadow-sm transition active:scale-95 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResign(false)}
                      className="rounded-2xl bg-white/15 px-3 py-2 text-xs font-black text-white transition active:scale-95"
                      style={{ border: "1px solid rgba(255,255,255,0.25)" }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={resignMutation.isPending}
                    onClick={() => setConfirmResign(true)}
                    className="shrink-0 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-black text-white backdrop-blur transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
                    style={{ border: "1px solid rgba(255,255,255,0.25)" }}
                  >
                    Resign
                  </button>
                )
              )}
            </div>
          </div>

          {/* ── Workday Actions ── */}
          {employed ? (
            !isActionsLoading && officeActions.length > 0 ? (
              <section className="space-y-3 pb-6">
                <div>
                  <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Workday</h2>
                  <p className="text-[11px] font-semibold text-slate-400">
                    Signature moves &amp; career actions for your active role
                  </p>
                </div>
                <ActionList
                  actions={officeActions}
                  onSelect={handleAction}
                  disabled={isPending}
                  pendingActionId={pendingActionId}
                  idPrefix="office-action"
                />
              </section>
            ) : !isActionsLoading ? (
              <div className="rounded-3xl border border-slate-100 bg-white/80 p-6 text-center text-xs font-bold text-slate-400">
                No workday actions left right now. Check back next year!
              </div>
            ) : null
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-slate-100 bg-white/85 p-8 text-center shadow-xs backdrop-blur-xl">
              <div className="text-3xl">💼</div>
              <p className="text-sm font-black text-slate-700">You don&apos;t have an active role right now.</p>
              <p className="text-xs font-semibold text-slate-400">
                Head over to the Job Market to land your next gig.
              </p>
              <Link
                href="/office/jobs"
                className="mt-1 inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-black text-white shadow-sm transition active:scale-95"
              >
                Browse Job Market
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </Link>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
