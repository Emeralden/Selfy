"use client";

import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ErrorState from "../components/ErrorState";
import ChoicePicker from "../components/ChoicePicker";
import CohortPills from "../components/CohortPills";
import { ActionList } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";
import { levelColor } from "@/lib/levelColors";

export default function UniversityPage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: standing, isLoading: isStandingLoading } = useQuery({
    queryKey: ["university-standing", charId, character?.grades, character?.discipline],
    queryFn: async () => (await apiClient.get(`/university/${charId}/standing`)).data,
    enabled: !!charId && character?.grades != null,
  });

  const { data: uniActions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["university-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/university/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "university",
    charId,
    charAge: character?.age,
    popupIcon: "account_balance",
    extraInvalidate: [["university-actions", charId], ["university-standing", charId], ["net-worth", charId]],
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load university standing." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character || isStandingLoading) {
    return <LoadingScreen />;
  }

  const cgpaData = standing ?? { cgpa: "...", label: "Loading...", level: "" as string };
  const cgpaColor = levelColor(standing?.level);
  const college = standing?.college;
  const attPct = standing?.attendance?.pct ?? 70;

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
          <PhaseHeader title="University" icon="account_balance" accentColor="#7C3AED" />

          {/* College Identity Hero */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: college?.bg ?? "linear-gradient(135deg, #1e0a38 0%, #2D1462 40%, #4C1D95 100%)",
              boxShadow: `0 8px 32px -8px ${college?.glow ?? "rgba(109,40,217,0.55)"}, 0 2px 8px rgba(0,0,0,0.3)`,
            }}
          >
            <div
              className="pointer-events-none absolute -top-10 -right-10 h-44 w-44 rounded-full opacity-60"
              style={{ background: college?.blobA ?? "radial-gradient(circle, rgba(167,139,250,0.35), transparent 70%)" }}
            />
            <div
              className="pointer-events-none absolute -bottom-8 -left-8 h-28 w-28 rounded-full opacity-50"
              style={{ background: college?.blobB ?? "radial-gradient(circle, rgba(124,58,237,0.25), transparent 70%)" }}
            />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 pt-1">
                <div
                  className="mb-3 inline-flex items-center gap-2 rounded-xl px-3 py-1.5"
                  style={{ background: "rgba(255,255,255,0.10)", border: "1px solid rgba(255,255,255,0.18)" }}
                >
                  <span className="material-symbols-outlined text-[14px] text-violet-300">school</span>
                  <span className="text-[11px] font-black uppercase tracking-widest text-violet-200">
                    {college?.acronym ?? "UNI"}
                  </span>
                </div>

                <h2
                  className="text-[22px] font-black leading-tight tracking-tight text-white"
                  style={{ textShadow: "0 2px 10px rgba(0,0,0,0.3)" }}
                >
                  {college?.name ?? "University"}
                </h2>
                <p className="mt-1 text-[12px] font-semibold text-violet-300/80">{college?.branch ?? ""}</p>
              </div>

              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl"
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1.5px solid rgba(255,255,255,0.15)",
                  backdropFilter: "blur(8px)",
                }}
              >
                <span className="material-symbols-outlined text-[36px] text-violet-200">account_balance</span>
              </div>
            </div>

            <div
              className="relative z-10 mt-5 flex overflow-hidden rounded-2xl"
              style={{
                background: "rgba(255,255,255,0.10)",
                border: "1px solid rgba(255,255,255,0.18)",
                backdropFilter: "blur(12px)",
              }}
            >
              <div className="flex-1 px-4 py-3">
                <span className="text-[9px] font-black uppercase tracking-[0.18em] text-white/50">CGPA</span>
                <p className="mt-0.5 text-[26px] font-black leading-none tracking-tight text-white">{cgpaData.cgpa}</p>
                <span className="mt-1 inline-block text-[10px] font-black tracking-wide" style={{ color: cgpaColor }}>
                  {cgpaData.label}
                </span>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.12)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${character.grades ?? 50}%`,
                      background: "linear-gradient(to right, rgba(255,255,255,0.45), rgba(255,255,255,0.85))",
                    }}
                  />
                </div>
              </div>

              <div className="w-px self-stretch" style={{ background: "rgba(255,255,255,0.12)" }} />

              <div className="flex-1 px-4 py-3">
                <span className="text-[9px] font-black uppercase tracking-[0.18em] text-white/50">Attendance</span>
                <p className="mt-0.5 text-[26px] font-black leading-none tracking-tight text-white">{attPct}%</p>
                {standing?.attendance?.label && (
                  <span
                    className="mt-1 inline-block text-[10px] font-black tracking-wide"
                    style={{ color: levelColor(standing.attendance.level) }}
                  >
                    {standing.attendance.label}
                  </span>
                )}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.12)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${attPct}%`,
                      background: "linear-gradient(to right, rgba(255,255,255,0.45), rgba(255,255,255,0.85))",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <CohortPills
            pills={[
              { id: "uni-classmates", label: "Peers", emoji: "👥", href: "/school/classmates" },
              { id: "uni-teachers", label: "Faculty", emoji: "🎓", href: "/school/teachers" },
            ]}
          />

          <ActionList actions={uniActions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="university-action" />
          {uniActions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
