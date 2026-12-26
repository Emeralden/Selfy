"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ChoicePicker from "../components/ChoicePicker";
import CohortPills from "../components/CohortPills";
import { ActionList } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { usePopupStore } from "../store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { levelColor } from "@/lib/levelColors";

export default function ExamPrepPage() {
  const router = useRouter();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const queryClient = useQueryClient();
  const showPopup = usePopupStore((s) => s.showPopup);

  const { data: character, isLoading } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: rankData } = useQuery({
    queryKey: ["exam-rank", charId, character?.grades, character?.discipline, character?.game_state],
    queryFn: async () => (await apiClient.get(`/exam-prep/${charId}/rank`)).data,
    enabled: !!charId && character?.grades != null,
  });

  const { data: ageActions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["exam-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/exam-prep/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "exam-prep",
    charId,
    popupIcon: "menu_book",
    extraInvalidate: [["exam-actions", charId], ["exam-rank", charId]],
  });

  const resultMutation = useMutation<{ title: string; body: string; scenarios?: unknown[] }, Error, string>({
    mutationFn: async (choice) =>
      (await apiClient.post(`/life/${charId}/prompt-choice`, { event_id: "result_day_choice", choice_id: choice })).data,
    onSuccess: (data, choice) => {
      if (data.scenarios && data.scenarios.length > 0) {
        usePopupStore.getState().enqueueScenarios(data.scenarios as never);
      } else {
        showPopup(data.body, data.title, "grading");
      }
      for (const key of ["character", "exam-rank", "exam-actions", "events", "university-standing", "npcs"]) {
        queryClient.invalidateQueries({ queryKey: [key, charId] });
      }
      if (choice === "accept" || choice === "accept_cet") {
        router.push("/university");
      } else if (choice === "quit_uni") {
        router.push("/");
      }
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Couldn't submit your choice — please try again.";
      showPopup(String(detail), "Oops!", "error");
    },
  });

  if (isLoading || !character) {
    return <LoadingScreen accentClass="text-red-500" />;
  }

  const airData = rankData ?? { air: "...", label: "Calculating...", level: "" as string, stress: 0 };
  const airColor = levelColor(airData.level);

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
          <PhaseHeader title="Exam Prep" icon="menu_book" accentColor="#EF4444" />

          {/* Mock Test Predictor */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: "linear-gradient(135deg, #1a0505 0%, #3B0A0A 40%, #7F1D1D 100%)",
              boxShadow: "0 8px 32px -8px rgba(220,38,38,0.55), 0 2px 8px rgba(0,0,0,0.3)",
            }}
          >
            <div
              className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 animate-pulse rounded-full"
              style={{ background: "radial-gradient(circle, rgba(239,68,68,0.25), transparent 70%)" }}
            />
            <div className="relative z-10 flex items-start justify-between">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-red-400/80">
                    Mock Test Predictor
                  </span>
                  <span className="inline-flex h-1.5 w-1.5 animate-ping rounded-full bg-red-400" />
                </div>
                <h2 className="text-2xl font-black tracking-tight text-white">Expected AIR 📊</h2>
                <div
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1"
                  style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)" }}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: airColor, boxShadow: `0 0 8px ${airColor}` }}
                  />
                  <span className="text-[11px] font-black tracking-wide text-white/80">{airData.label}</span>
                </div>
              </div>

              <div
                className="flex min-w-20 flex-col items-center justify-center rounded-2xl px-3 py-3"
                style={{
                  background: "rgba(0,0,0,0.35)",
                  border: `1.5px solid ${airColor}55`,
                  boxShadow: `0 0 24px -6px ${airColor}66`,
                  backdropFilter: "blur(8px)",
                }}
              >
                <span className="text-[11px] font-black uppercase leading-none tracking-widest" style={{ color: airColor }}>
                  AIR
                </span>
                <span
                  className="mt-1 text-center font-black leading-tight"
                  style={{
                    fontSize: airData.air.length > 7 ? "0.85rem" : "1.1rem",
                    color: "#fff",
                    textShadow: `0 0 16px ${airColor}`,
                  }}
                >
                  {airData.air}
                </span>
              </div>
            </div>

            <div className="relative z-10 mt-5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-300/60">Stress Level</span>
                <span className="text-[10px] font-bold text-red-300/80">{airData.stress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.07)" }}>
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${airData.stress}%`,
                    background: "linear-gradient(to right, #F97316, #EF4444, #B91C1C)",
                    boxShadow: "0 0 12px rgba(239,68,68,0.6)",
                  }}
                />
              </div>
            </div>
          </div>

          {rankData?.result_pending && (
            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-600">Result Day 📝</p>
              <h3 className="mt-1 text-lg font-black text-slate-800">
                {rankData.tier === "TooLow"
                  ? "No merit seat qualified"
                  : `${rankData.college?.name} seat available`}
              </h3>
              <p className="mt-1 text-[12px] font-semibold text-slate-500">
                Choose your next step carefully — your one Drop Year or management quota shot is on the line.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {(rankData.choices?.length
                  ? (rankData.choices as Array<{ slug: string; label: string; variant?: string }>)
                  : [
                      { slug: "accept", label: "Accept Seat 🎓", variant: "primary" },
                      { slug: "drop", label: "Drop Year 😭", variant: "danger" },
                    ]
                ).map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    id={`result-${c.slug}`}
                    disabled={resultMutation.isPending}
                    onClick={() => resultMutation.mutate(c.slug)}
                    className={`flex-1 min-w-[140px] rounded-2xl px-4 py-3 text-sm font-black active:scale-95 disabled:opacity-60 ${
                      c.variant === "primary"
                        ? "bg-primary text-white"
                        : c.variant === "danger"
                        ? "border border-rose-200 bg-white text-rose-500"
                        : "border border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <CohortPills
            pills={[
              { id: "exam-classmates", label: "Batchmates", emoji: "👥", href: "/school/classmates" },
              { id: "exam-teachers", label: "Faculty", emoji: "🎓", href: "/school/teachers" },
            ]}
          />

          <ActionList actions={ageActions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="exam-age" />
          {ageActions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
