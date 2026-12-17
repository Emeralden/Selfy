"use client";

import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ChoicePicker from "../components/ChoicePicker";
import { ActionList, CoreActionGrid } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";

const CORE_ACTIONS: PhaseAction[] = [
  { id: "estate", label: "Estate", description: "", emoji: "🏠", theme: "purple", route: "/lifestyle/estate", action_type: "static", yearly_limit: 99 },
  { id: "bazaar", label: "Bazaar", description: "", emoji: "🛒", theme: "joy", route: "/lifestyle/bazaar", action_type: "static", yearly_limit: 99 },
  { id: "leisure", label: "Leisure", description: "", emoji: "🎯", theme: "green", route: "/lifestyle/leisure", action_type: "static", yearly_limit: 99 },
];

export default function LifestylePage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: lifestyleActions = [], isLoading: isActionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["lifestyle-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/lifestyle/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } = useActionHandler({
    phase: "lifestyle",
    charId,
    popupIcon: "casino",
    extraInvalidate: [["lifestyle-actions", charId]],
  });

  if (isLoading || !character) {
    return <LoadingScreen />;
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
          <PhaseHeader title="Lifestyle" icon="casino" accentColor="#1D4ED8" />

          <CoreActionGrid actions={CORE_ACTIONS} onSelect={handleAction} idPrefix="lifestyle-core" />

          {!isActionsLoading && lifestyleActions.length > 0 && (
            <ActionList actions={lifestyleActions} onSelect={handleAction} disabled={isPending} idPrefix="lifestyle-action" />
          )}

          {!isActionsLoading && lifestyleActions.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-100 bg-white/70 px-6 py-12 text-center shadow-sm backdrop-blur-xl">
              <span className="material-symbols-outlined text-4xl text-slate-300">do_not_disturb_on</span>
              <p className="text-sm font-bold text-slate-400">No lifestyle actions available at this age.</p>
              <p className="text-xs text-slate-300">Age up to unlock new options! 🎂</p>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
