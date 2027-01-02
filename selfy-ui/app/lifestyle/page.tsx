"use client";

import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ErrorState from "../components/ErrorState";
import ChoicePicker from "../components/ChoicePicker";
import { ActionList, CoreActionGrid } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";
import { PET_ACTION_IDS } from "../social/pet/petActions";
import { CATEGORY_BY_SLUG, LIFESTYLE_CATEGORIES, LIFESTYLE_PAGE_SLUGS, NESTED_PAGE_ACTION_IDS } from "./categories";

export default function LifestylePage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: lifestyleActions = [], isLoading: isActionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["lifestyle-actions", charId, character?.age, character?.stage, (character?.tags ?? []).join(",")],
    queryFn: async () => (await apiClient.get(`/lifestyle/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "lifestyle",
    charId,
    charAge: character?.age,
    popupIcon: "casino",
    extraInvalidate: [["lifestyle-actions", charId], ["net-worth", charId]],
  });

  const availableHubs = new Set(lifestyleActions.map((a) => a.hub).filter(Boolean));

  const activities: PhaseAction[] = LIFESTYLE_CATEGORIES.filter(
    (cat) => LIFESTYLE_PAGE_SLUGS.has(cat.slug) && availableHubs.has(cat.slug)
  ).map((cat) => ({
    id: cat.slug,
    label: cat.label,
    description: "",
    emoji: cat.emoji,
    theme: cat.theme,
    route: `/lifestyle/${cat.slug}`,
    action_type: "static",
    yearly_limit: 99,
  }));

  const inPrison = character?.stage === "Prison";
  const visibleLifestyleActions = lifestyleActions.filter(
    (a) =>
      !PET_ACTION_IDS.has(a.id) &&
      !NESTED_PAGE_ACTION_IDS.has(a.id) &&
      a.hub !== "pets" &&
      !(a.hub && CATEGORY_BY_SLUG[a.hub])
  );

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load lifestyle options." onRetry={() => refetch()} />
      </div>
    );
  }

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

        <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
          <PhaseHeader title="Lifestyle" icon="casino" accentColor="#1D4ED8" />

          {!isActionsLoading && visibleLifestyleActions.length > 0 && (
            <section className="space-y-2">
              <h2 className="px-1 text-[11px] font-black uppercase tracking-widest text-slate-500">
                Quick Actions
              </h2>
              <ActionList actions={visibleLifestyleActions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="lifestyle-action" />
            </section>
          )}

          {activities.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                🎯 Activities &amp; Hubs
              </h2>
              <CoreActionGrid actions={activities} onSelect={handleAction} idPrefix="lifestyle-activities" />
            </section>
          )}

          {!isActionsLoading && visibleLifestyleActions.length === 0 && activities.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-100 bg-white/70 px-6 py-12 text-center shadow-sm backdrop-blur-xl">
              <span className="material-symbols-outlined text-4xl text-slate-400">do_not_disturb_on</span>
              <p className="text-sm font-bold text-slate-600">
                {inPrison ? "Outside-world lifestyle districts are locked while in prison." : "No lifestyle actions available at this age."}
              </p>
              {!inPrison && <p className="text-xs text-slate-500">Age up to unlock new options! 🎂</p>}
            </div>
          )}
        </main>
      </div>
    </>
  );
}
