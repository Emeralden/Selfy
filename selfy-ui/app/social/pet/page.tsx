"use client";

import { useQuery } from "@tanstack/react-query";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import ChoicePicker from "@/app/components/ChoicePicker";
import { ActionList } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { useV3Sim } from "@/lib/useV3Sim";
import { formatINR } from "@/lib/format";
import { apiClient } from "@/lib/apiClient";
import { PET_ACTION_IDS } from "./petActions";

export default function PetPage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const {
    data: v3Pets,
    isLoading: petsLoading,
    isError: petsError,
    refetch: refetchPets,
    act: petAct,
    confirmAction,
  } = useV3Sim({
    sim: "pets",
    queryKey: "v3-pets",
    defaultIcon: "pets",
    extraInvalidate: [["lifestyle-actions", charId]],
  });

  const { data: lifestyleActions = [], isLoading: actionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["lifestyle-actions", charId, character?.age, character?.stage, (character?.tags ?? []).join(",")],
    queryFn: async () => (await apiClient.get(`/lifestyle/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const primaryPet = v3Pets?.pets?.[0];
  const petName = (primaryPet?.name || character?.game_state?.flags?.pet_name) as string | undefined;
  const petEmoji = (primaryPet?.emoji || character?.game_state?.flags?.pet_emoji || "🐾") as string;
  const petAge = Number(primaryPet?.age ?? character?.game_state?.counters?.pet_age ?? 0);
  const petHealth = Math.max(0, Math.min(100, Number(primaryPet?.health ?? character?.game_state?.counters?.pet_health ?? 100)));

  const petActions = lifestyleActions.filter((a) => PET_ACTION_IDS.has(a.id));

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } = useActionHandler({
    phase: "lifestyle",
    charId,
    charAge: character?.age,
    popupIcon: "pets",
    extraInvalidate: [["lifestyle-actions", charId], ["v3-pets", charId]],
  });

  if (!charId || isLoading || petsLoading) return <LoadingScreen />;
  if (isError || petsError || !character) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState
          message="Could not load your Pets dashboard."
          onRetry={() => {
            refetch();
            refetchPets();
          }}
        />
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
          <PhaseHeader title={petName || "Pets & Adoption"} icon="pets" backHref="/social" accentColor="#059669" />

          {petName && (
            <section className="rounded-[24px] border border-emerald-100 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-4">
                <div
                  className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-[20px] text-5xl"
                  style={{ background: "rgba(16,185,129,0.10)", border: "1.5px solid rgba(16,185,129,0.22)" }}
                >
                  {petEmoji}
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-2xl font-black tracking-tight text-slate-800">
                    {petName}
                  </h2>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700">
                      Pet
                    </span>
                    <span className="text-xs font-bold text-slate-400">Age {petAge}</span>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-500">
                      <span>Health</span>
                      <span className="text-emerald-600">{petHealth}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${petHealth}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {petName && !actionsLoading && petActions.length > 0 && (
            <ActionList
              actions={petActions}
              onSelect={handleAction}
              disabled={isPending}
              idPrefix="pet-action"
            />
          )}

          {v3Pets && (
            <section className="space-y-3 pt-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Multi-Pet Roster ({v3Pets.pets.length}/{v3Pets.max_pets})
              </h3>
              {v3Pets.pets.length === 0 ? (
                <p className="rounded-2xl border border-slate-100 bg-white p-4 text-center text-xs font-bold text-slate-500">
                  No pets yet! Adopt a companion below. 🐾
                </p>
              ) : (
                <div className="space-y-2">
                  {v3Pets.pets.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between rounded-2xl border border-emerald-100 bg-white p-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{p.emoji}</span>
                        <div>
                          <div className="text-sm font-black text-slate-800">{p.name} · {p.breed}</div>
                          <div className="text-[11px] font-bold text-slate-400">Age {p.age} · HP {p.health}% · Crazy {p.craziness}%</div>
                        </div>
                      </div>
                      {p.id !== "legacy_pet" && (
                        <div className="flex gap-1">
                          <button type="button" disabled={petAct.isPending} onClick={() => petAct.mutate({ action: "care_pet", payload: { pet_id: p.id, mode: "walk" } })} className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-black text-emerald-700 disabled:opacity-50">Walk</button>
                          <button type="button" disabled={petAct.isPending} onClick={() => petAct.mutate({ action: "care_pet", payload: { pet_id: p.id, mode: "vet" } })} className="rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-black text-sky-700 disabled:opacity-50">Vet</button>
                          <button
                            type="button"
                            disabled={petAct.isPending}
                            onClick={() =>
                              confirmAction(
                                `Rehome ${p.name}? 🐾`,
                                `Find a new family home for ${p.name}? This removes them from your roster.`,
                                "release_pet",
                                { pet_id: p.id },
                                "Rehome Pet"
                              )
                            }
                            className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-black text-rose-600 disabled:opacity-50"
                          >
                            Rehome
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {v3Pets.pets.length < v3Pets.max_pets && (
                <div className="grid grid-cols-2 gap-2">
                  {v3Pets.breeds.map((b: any) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={petAct.isPending}
                      onClick={() => petAct.mutate({ action: "adopt_pet", payload: { breed_id: b.id } })}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-white px-3 py-2 text-left text-xs font-black text-slate-700 shadow-xs disabled:opacity-50"
                    >
                      <span>{b.emoji} {b.name}</span>
                      <span className="text-emerald-600">{b.cost === 0 ? "Free" : formatINR(b.cost)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </>
  );
}
