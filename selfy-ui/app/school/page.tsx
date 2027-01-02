"use client";

import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ChoicePicker from "../components/ChoicePicker";
import CohortPills from "../components/CohortPills";
import { ActionList, CoreActionGrid } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { usePopupStore } from "../store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { levelColor } from "@/lib/levelColors";
import { TAGS } from "@/lib/tags";

type SchoolSummary = {
  grades: number;
  grade: { base: string; suffix: string; level: string };
  status: { label: string; emoji: string };
  dropped_out: boolean;
  has_tuition: boolean;
  tuition_track?: string;
};

const SOCIAL_PILLS = [
  { id: "school-classmates", label: "Classmates", emoji: "👥", href: "/school/classmates" },
  { id: "school-teachers", label: "Teachers", emoji: "🎓", href: "/school/teachers" },
];

export default function SchoolPage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const queryClient = useQueryClient();
  const showPopup = usePopupStore((s) => s.showPopup);

  const { data: character, isLoading } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: summary } = useQuery<SchoolSummary>({
    queryKey: ["school-summary", charId, character?.grades, character?.age, character?.tags],
    queryFn: async () => (await apiClient.get(`/school/${charId}/summary`)).data,
    enabled: !!charId && character != null,
  });

  const { data: ageActions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["school-actions", charId, character?.age, character?.tags],
    queryFn: async () => (await apiClient.get(`/school/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "school",
    charId,
    charAge: character?.age,
    popupIcon: "school",
    extraInvalidate: [
      ["school-actions", charId],
      ["school-summary", charId],
      ["npcs", charId],
    ],
  });

  const leaveTuitionMutation = useMutation({
    mutationFn: async () => (await apiClient.delete(`/school/${charId}/tuition`)).data,
    onSuccess: (data) => {
      if (data?.body) showPopup(data.body, data.title, "school");
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["school-actions", charId] });
      queryClient.invalidateQueries({ queryKey: ["school-summary", charId] });
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Couldn't leave tuition — please try again.";
      showPopup(String(detail), "Oops!", "error");
    },
  });

  const rejoinMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/school/${charId}/rejoin`)).data,
    onSuccess: (data) => {
      showPopup(data.body, data.title, "school");
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["npcs", charId] });
      queryClient.invalidateQueries({ queryKey: ["school-actions", charId] });
      queryClient.invalidateQueries({ queryKey: ["school-summary", charId] });
    },
    onError: () => showPopup("Something went wrong.", "Oops!", "error"),
  });

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const isDropout = summary?.dropped_out ?? (character?.tags ?? []).includes(TAGS.SCHOOL_DROPOUT);
  const hasTuition = summary?.has_tuition ?? (character?.tags ?? []).includes(TAGS.TUITION);
  const grades = summary?.grades ?? character.grades ?? 50;
  const grade = summary?.grade ?? { base: "C", suffix: "", level: "average" };
  const status = summary?.status ?? { label: "Average Kid", emoji: "😊" };
  const gradeGlow = levelColor(grade.level);

  const coreActions = ageActions.filter((a) => a.category === "core");
  const regularActions = ageActions.filter((a) => a.category !== "core");

  if (isDropout) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <main className="hide-scrollbar mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 overflow-y-auto px-5 py-5">
          <div
            className="flex h-24 w-24 items-center justify-center rounded-3xl shadow-inner"
            style={{
              background: "linear-gradient(135deg,#FEF2F2,#FEE2E2)",
              border: "1.5px solid rgba(239,68,68,0.2)",
            }}
          >
            <span className="text-5xl">🚪</span>
          </div>

          <div className="space-y-2 px-4 text-center">
            <h1 className="text-3xl font-black tracking-tight text-slate-800">Dropped Out</h1>
            <p className="text-[14px] font-semibold leading-relaxed text-slate-400">
              You walked away. The gate closed behind you.
              <br />
              The future is completely unwritten.
            </p>
          </div>

          <button
            id="school-rejoin"
            type="button"
            onClick={() => rejoinMutation.mutate()}
            disabled={rejoinMutation.isPending}
            className="flex items-center gap-2.5 rounded-2xl px-6 py-3.5 text-[14px] font-black tracking-wide transition-all duration-200 active:scale-[0.97] disabled:opacity-50"
            style={{
              background: "linear-gradient(135deg,#6D28D9,#4F46E5)",
              color: "#fff",
              boxShadow: "0 8px 24px -8px rgba(109,40,217,0.45)",
            }}
          >
            <span className="material-symbols-outlined text-[18px]">school</span>
            {rejoinMutation.isPending ? "Rejoining…" : "Rejoin School"}
          </button>

          <Link href="/" className="text-[12px] font-bold text-slate-400 underline underline-offset-2">
            Back to life
          </Link>
        </main>
      </div>
    );
  }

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
          <PhaseHeader title="School" icon="school" />

          {/* Report Card */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: "linear-gradient(135deg, #8B5CF6 0%, #6D28D9 50%, #5B21B6 100%)",
              boxShadow: "0 8px 24px -8px rgba(109, 40, 217, 0.35)",
            }}
          >
            <div
              className="pointer-events-none absolute -top-8 -right-8 h-32 w-32 rounded-full opacity-20"
              style={{ background: "radial-gradient(circle, #C4B5FD, transparent 70%)" }}
            />
            <div
              className="pointer-events-none absolute -bottom-6 -left-6 h-24 w-24 rounded-full opacity-15"
              style={{ background: "radial-gradient(circle, #DDD6FE, transparent 70%)" }}
            />

            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white">Report Card 📋</h2>
                <div
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1"
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    backdropFilter: "blur(10px)",
                    border: "1px solid rgba(255,255,255,0.25)",
                  }}
                >
                  <span className="text-base leading-none">{status.emoji}</span>
                  <span className="text-[12px] font-black tracking-wide text-white">{status.label}</span>
                </div>
              </div>
              <div
                className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl"
                style={{
                  background: "rgba(255,255,255,0.15)",
                  backdropFilter: "blur(12px)",
                  border: "1.5px solid rgba(255,255,255,0.25)",
                }}
              >
                <span
                  className="font-black leading-none"
                  style={{
                    fontSize: "2.25rem",
                    color: "#fff",
                    textShadow: `0 0 20px ${gradeGlow}, 0 2px 8px rgba(0,0,0,0.2)`,
                  }}
                >
                  {grade.base}
                  {grade.suffix && (
                    <sup style={{ fontSize: "1rem", verticalAlign: "super", lineHeight: 0 }}>
                      {grade.suffix}
                    </sup>
                  )}
                </span>
                <span className="mt-0.5 text-[10px] font-bold text-purple-200/70">GRADE</span>
              </div>
            </div>

            <div className="relative z-10 mt-4">
              <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.12)" }}>
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${grades}%`,
                    background: "linear-gradient(to right, rgba(255,255,255,0.5), rgba(255,255,255,0.9))",
                    boxShadow: "0 0 10px rgba(255,255,255,0.4)",
                  }}
                />
              </div>
              <div className="mt-1.5 flex justify-between">
                <span className="text-[10px] font-bold text-purple-200/60">0</span>
                <span className="text-[10px] font-bold text-purple-200/60">{grades} / 100</span>
              </div>
            </div>
          </div>

          {hasTuition && (
            <div
              className="relative overflow-hidden rounded-3xl px-5 py-6"
              style={{
                background: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 55%, #a7f3d0 100%)",
                border: "1.5px solid rgba(52,211,153,0.3)",
                boxShadow: "0 6px 24px -6px rgba(16,185,129,0.25), inset 0 1px 0 rgba(255,255,255,0.8)",
              }}
            >
              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-2xl"
                    style={{
                      background: "rgba(16,185,129,0.12)",
                      border: "1.5px solid rgba(16,185,129,0.25)",
                    }}
                  >
                    🎒
                  </div>
                  <div>
                    <p className="text-[15px] font-black tracking-tight text-emerald-900">Tuition</p>
                    <p className="text-[11px] font-bold text-emerald-600/80">
                      Stream: {(summary?.tuition_track ?? "jee").toUpperCase()}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="school-leave-tuition"
                  onClick={() => leaveTuitionMutation.mutate()}
                  disabled={leaveTuitionMutation.isPending}
                  className="rounded-xl px-3 py-1.5 text-[11px] font-black tracking-wide transition-all duration-150 active:scale-95 disabled:opacity-50"
                  style={{
                    background: "rgba(239,68,68,0.08)",
                    color: "#dc2626",
                    border: "1.5px solid rgba(239,68,68,0.18)",
                  }}
                >
                  {leaveTuitionMutation.isPending ? "Leaving…" : "Leave Tuition"}
                </button>
              </div>
            </div>
          )}

          <CohortPills pills={SOCIAL_PILLS} />
          <CoreActionGrid actions={coreActions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="school-core" />
          <ActionList actions={regularActions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="school-age" />
          {regularActions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
