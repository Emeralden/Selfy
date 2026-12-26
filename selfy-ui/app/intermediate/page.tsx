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

export default function IntermediatePage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: actions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["intermediate-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/intermediate/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "intermediate",
    charId,
    charAge: character?.age,
    popupIcon: "palette",
    extraInvalidate: [["intermediate-actions", charId]],
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load Intermediate status." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen accentClass="text-violet-500" />;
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
          <PhaseHeader title="Intermediate (Arts)" icon="palette" accentColor="#8B5CF6" />

          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: "linear-gradient(135deg, #2E1065 0%, #5B21B6 55%, #7C3AED 100%)",
              boxShadow: "0 8px 32px -8px rgba(139,92,246,0.45)",
            }}
          >
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-200/80">
              No Entrance Rat Race
            </span>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-white">Arts Era 🎨☕</h2>
            <p className="mt-1.5 text-[12px] font-semibold text-violet-100/85">
              Zero coaching stress, max vibes. Cruise through 11th &amp; 12th and head straight into a 3-year B.A. degree at 18.
            </p>
          </div>

          <CohortPills
            pills={[
              { id: "inter-classmates", label: "Classmates", emoji: "👥", href: "/school/classmates" },
              { id: "inter-teachers", label: "Faculty", emoji: "🎓", href: "/school/teachers" },
            ]}
          />

          <ActionList actions={actions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="inter-act" />
          {actions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
