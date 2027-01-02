"use client";

import { useQuery } from "@tanstack/react-query";
import ChoicePicker from "@/app/components/ChoicePicker";
import { ActionList } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";

export default function LifestyleActionStrip({
  actionIds,
  title = "Related Actions",
  idPrefix,
  popupIcon = "auto_awesome",
}: {
  actionIds: ReadonlySet<string>;
  title?: string;
  idPrefix: string;
  popupIcon?: string;
}) {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: lifestyleActions = [] } = useQuery<PhaseAction[]>({
    queryKey: ["lifestyle-actions", charId, character?.age, character?.stage, (character?.tags ?? []).join(",")],
    queryFn: async () => (await apiClient.get(`/lifestyle/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null,
  });

  const matched = lifestyleActions.filter((a) => actionIds.has(a.id));

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "lifestyle",
    charId,
    charAge: character?.age,
    popupIcon,
    extraInvalidate: [["lifestyle-actions", charId], ["net-worth", charId]],
  });

  if (matched.length === 0) return null;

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
      <section className="space-y-2.5 pt-1">
        <h3 className="px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">{title}</h3>
        <ActionList
          actions={matched}
          onSelect={handleAction}
          disabled={isPending}
          pendingActionId={pendingActionId}
          idPrefix={idPrefix}
        />
      </section>
    </>
  );
}
