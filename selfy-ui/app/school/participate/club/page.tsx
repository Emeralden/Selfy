"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import ErrorState from "@/app/components/ErrorState";
import ChoicePicker from "@/app/components/ChoicePicker";
import { ActionList } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { usePopupStore } from "@/app/store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { TAGS } from "@/lib/tags";
import { CLUB_ACTION_IDS } from "../clubActions";

type ClubInfo = { club: string; emoji: string; key: string } | { club: null };

export default function ActiveClubPage() {
  const rawCharId = useCharacterStore((s) => s.charId);
  const charId = rawCharId ?? "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const showPopup = usePopupStore((s) => s.showPopup);
  const showScenario = usePopupStore((s) => s.showScenario);

  const { data: character } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!rawCharId,
  });

  const { data: clubInfo, isLoading: clubLoading, isError: clubError, refetch: refetchClub } = useQuery<ClubInfo>({
    queryKey: ["participate-club", charId],
    queryFn: async () => (await apiClient.get(`/participate/${charId}/club`)).data,
    enabled: !!rawCharId,
  });

  const { data: allActivities = [], isLoading: actionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["participate-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/participate/${charId}/actions`)).data,
    enabled: !!rawCharId && character?.age != null,
  });

  const clubActions = allActivities.filter((a) => CLUB_ACTION_IDS.has(a.id));

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } = useActionHandler({
    phase: "participate",
    charId,
    charAge: character?.age,
    popupIcon: "emoji_events",
    extraInvalidate: [["participate-actions", charId], ["participate-club", charId]],
  });

  const leaveClubMutation = useMutation({
    mutationFn: async () => (await apiClient.delete(`/participate/${charId}/club/leave`)).data,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["participate-club", charId] });
      queryClient.invalidateQueries({ queryKey: ["participate-clubs", charId] });
      queryClient.invalidateQueries({ queryKey: ["participate-actions", charId] });
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["events", charId] });
      showPopup(data?.body ?? "You've left the club.", data?.title ?? "Left the Club 👋", "emoji_events");
      router.push("/school/participate");
    },
    onError: () => showPopup("Something went wrong.", "Oops!", "error"),
  });

  useEffect(() => {
    if (!clubLoading && rawCharId && clubInfo && !clubInfo.club) {
      router.replace("/school/participate");
    }
  }, [clubLoading, rawCharId, clubInfo, router]);

  function handleLeaveClub() {
    if (!clubInfo?.club) return;
    showScenario(
      "Leave the Club? 🚪",
      `Are you sure you want to leave ${clubInfo.club}? You can always join another one later.`,
      [
        { label: "Yes, leave", slug: "confirm", variant: "danger" },
        { label: "Cancel", slug: "cancel", variant: "muted" },
      ],
      (slug) => {
        if (slug === "confirm") leaveClubMutation.mutate();
      },
      "emoji_events"
    );
  }

  const isCaptain = Array.isArray(character?.tags) && character.tags.includes(`${TAGS.CLUB_PREFIX}Captain`);
  const isLoading = !rawCharId || clubLoading || actionsLoading;

  if (clubError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Could not load club details." onRetry={() => refetchClub()} />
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
          <PhaseHeader
            title={clubInfo?.club ? clubInfo.club : "My Club"}
            icon="groups"
            backHref="/school/participate"
            accentColor="#7C3AED"
          />

          {isLoading ? (
            <div
              className="animate-pulse rounded-3xl p-5"
              style={{
                background: "linear-gradient(135deg,#F5F3FF,#EDE9FE)",
                border: "1.5px solid rgba(139,92,246,0.15)",
                minHeight: "96px",
              }}
            >
              <div className="h-3 w-24 rounded-full bg-violet-200/60" />
              <div className="mt-3 h-6 w-40 rounded-full bg-violet-200/80" />
            </div>
          ) : clubInfo?.club ? (
            <>
              <div
                className="relative overflow-hidden rounded-3xl p-5"
                style={{
                  background: "linear-gradient(135deg, #8B5CF6 0%, #6D28D9 50%, #5B21B6 100%)",
                  boxShadow: "0 8px 24px -8px rgba(109,40,217,0.35)",
                }}
              >
                <div className="relative z-10 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-purple-200/70">
                      Active Club
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-3xl">{(clubInfo as { club: string; emoji: string }).emoji}</span>
                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {(clubInfo as { club: string }).club}
                      </h2>
                    </div>
                    <div
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1"
                      style={{
                        background: "rgba(255,255,255,0.15)",
                        backdropFilter: "blur(10px)",
                        border: "1px solid rgba(255,255,255,0.25)",
                      }}
                    >
                      <span className="text-[12px] font-black tracking-wide text-white">
                        {isCaptain ? "🏅 Club Captain" : "Member in good standing"}
                      </span>
                    </div>
                  </div>

                  <button
                    id="club-page-leave"
                    type="button"
                    onClick={handleLeaveClub}
                    disabled={leaveClubMutation.isPending}
                    className="rounded-2xl px-4 py-2 text-[12px] font-black tracking-wide transition-all duration-150 active:scale-95 disabled:opacity-50"
                    style={{
                      background: "rgba(0,0,0,0.20)",
                      color: "#fff",
                      border: "1.5px solid rgba(255,255,255,0.25)",
                    }}
                  >
                    {leaveClubMutation.isPending ? "Leaving…" : "Leave"}
                  </button>
                </div>
              </div>

              <ActionList
                actions={clubActions}
                onSelect={handleAction}
                disabled={isPending}
                idPrefix="club-action"
              />
              {clubActions.length === 0 && (
                <div className="rounded-3xl border border-slate-100 bg-white/70 px-6 py-10 text-center text-sm font-bold text-slate-400">
                  No club activities available right now.
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </>
  );
}
