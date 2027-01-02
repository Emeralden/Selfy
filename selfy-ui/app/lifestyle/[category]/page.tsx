"use client";

import Link from "next/link";
import { use } from "react";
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
import { CATEGORY_BACK_HREF, CATEGORY_BY_SLUG, NESTED_PAGE_ACTION_IDS } from "../categories";

export default function LifestyleCategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = use(params);
  const meta = CATEGORY_BY_SLUG[category];
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);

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

  const socialActionMutation = useMutation<{ title: string; body: string; icon?: string }, Error, "meet" | "rishta">({
    mutationFn: async (kind) => (await apiClient.post(`/character/${charId}/npcs/${kind}`)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "favorite");
      queryClient.invalidateQueries({ queryKey: ["npcs", charId] });
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["events", charId] });
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Could not complete action.", "Oops!", "error");
    },
  });

  const actions = meta
    ? lifestyleActions.filter(
        (a) => !NESTED_PAGE_ACTION_IDS.has(a.id) && a.hub === category
      )
    : [];

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "lifestyle",
    charId,
    charAge: character?.age,
    popupIcon: meta?.icon ?? "casino",
    extraInvalidate: [["lifestyle-actions", charId], ["net-worth", charId]],
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load actions." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const age = Number(character.age ?? 0);
  const caps = character.capabilities;
  const showCartelCard = category === "crime" && (caps?.can_crime_cartel ?? (age >= 18 && character.stage !== "Prison"));
  const showLoveQuickBand = category === "love" && (caps?.can_meet ?? (age >= 18 && character.stage !== "Prison"));
  const showRishtaBtn = caps?.can_rishta ?? (age >= 22 && character.marital_status === "Single");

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
          <PhaseHeader
            title={meta?.title ?? "Lifestyle"}
            icon={meta?.icon ?? "casino"}
            backHref={CATEGORY_BACK_HREF[category] ?? "/lifestyle"}
            accentColor={meta?.accentColor ?? "#1D4ED8"}
          />

          {showLoveQuickBand && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                id="love-meet-btn"
                disabled={socialActionMutation.isPending}
                onClick={() => socialActionMutation.mutate("meet")}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-indigo-200/70 bg-indigo-50/80 px-4 py-3 text-xs font-black text-indigo-700 shadow-xs transition active:scale-95 disabled:opacity-50"
              >
                <span>💘</span> Meet Someone New
              </button>

              {showRishtaBtn && (
                <button
                  type="button"
                  id="love-rishta-btn"
                  disabled={socialActionMutation.isPending}
                  onClick={() => socialActionMutation.mutate("rishta")}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-pink-200/70 bg-pink-50/80 px-4 py-3 text-xs font-black text-pink-700 shadow-xs transition active:scale-95 disabled:opacity-50"
                >
                  <span>💍</span> Arranged Matchmaking
                </button>
              )}
            </div>
          )}

          {showCartelCard && (
            <Link
              href="/lifestyle/cartel"
              id="crime-cartel-hub"
              className="group flex items-center gap-4 rounded-3xl px-4 py-3.5 transition-all duration-200 active:scale-[0.98]"
              style={{
                background: "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)",
                border: "1.5px solid rgba(185,28,28,0.22)",
                boxShadow: "0 4px 20px -4px rgba(185,28,28,0.16), inset 0 1px 0 rgba(255,255,255,0.85)",
              }}
            >
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-105"
                style={{ background: "rgba(185,28,28,0.14)", border: "1.5px solid rgba(185,28,28,0.25)" }}
              >
                🧪
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black tracking-tight text-slate-800">Cartel &amp; Lab</p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-red-700/80">
                  Run underground labs, turf wars &amp; syndicate ops
                </p>
              </div>
              <span className="material-symbols-outlined shrink-0 text-[20px] text-red-500 transition-transform group-hover:translate-x-0.5">
                chevron_right
              </span>
            </Link>
          )}

          {!isActionsLoading && actions.length > 0 && (
            <ActionList
              actions={actions}
              onSelect={handleAction}
              disabled={isPending}
              pendingActionId={pendingActionId}
              idPrefix={`lifestyle-${category}`}
            />
          )}

          {!isActionsLoading && actions.length === 0 && !showCartelCard && !showLoveQuickBand && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-100 bg-white/70 px-6 py-12 text-center shadow-sm backdrop-blur-xl">
              <span className="material-symbols-outlined text-4xl text-slate-300">
                {meta?.icon ?? "do_not_disturb_on"}
              </span>
              <p className="text-sm font-bold text-slate-400">
                {meta?.emptyText ?? "No actions available right now."}
              </p>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
