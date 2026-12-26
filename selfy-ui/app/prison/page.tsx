"use client";

import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ErrorState from "../components/ErrorState";
import ChoicePicker from "../components/ChoicePicker";
import { ActionList } from "../components/ActionCard";
import { useCharacterStore } from "../store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";

export default function PrisonPage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: actions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["prison-actions", charId, character?.age, character?.stage],
    queryFn: async () => (await apiClient.get(`/prison/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "prison",
    charId,
    charAge: character?.age,
    popupIcon: "gavel",
    extraInvalidate: [["prison-actions", charId], ["net-worth", charId]],
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load prison status." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen accentClass="text-red-600" />;
  }

  const yearsLeft = Number(character.game_state?.counters?.prison_years_left ?? 0);
  const jailBehavior = Number(character.game_state?.counters?.jail_behavior ?? 0);
  const jailRespect = Number(character.game_state?.counters?.jail_respect ?? 0);
  const inGang = Array.isArray(character.tags) && character.tags.includes("Jail_Gang");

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
          <PhaseHeader title="Central Jail" icon="gavel" accentColor="#DC2626" />

          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{
              background: "linear-gradient(135deg, #1E1B18 0%, #450A0A 55%, #7F1D1D 100%)",
              boxShadow: "0 8px 32px -8px rgba(185,28,28,0.45)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-red-200/80">
                Doing Time
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold text-red-100 border border-white/15">
                  📜 Behavior {jailBehavior}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 border border-white/15">
                  👀 Respect {jailRespect}
                </span>
                {inGang && (
                  <span className="rounded-full bg-red-500/30 px-2.5 py-0.5 text-[10px] font-extrabold text-red-100 border border-red-300/30">
                    🕶️ Jail Gang
                  </span>
                )}
              </div>
            </div>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-white">
              {yearsLeft > 0 ? `${yearsLeft} Year${yearsLeft === 1 ? "" : "s"} Left ⛓️` : "Release Pending 🕊️"}
            </h2>
            <p className="mt-1.5 text-[12px] font-semibold text-red-100/85">
              Keep your head down, hit the yard iron, pitch early parole — or risk the wire.
            </p>
          </div>

          <ActionList actions={actions} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="prison-act" />
          {actions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
