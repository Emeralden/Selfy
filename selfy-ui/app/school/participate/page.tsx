"use client";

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
import { CLUB_ACTION_IDS } from "./clubActions";

type ClubInfo = { club: string; emoji: string; key: string } | { club: null };

export default function ParticipatePage() {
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

  const { data: clubInfo, isLoading: clubInfoLoading, isError: clubError, refetch: refetchClub } = useQuery<ClubInfo>({
    queryKey: ["participate-club", charId],
    queryFn: async () => (await apiClient.get(`/participate/${charId}/club`)).data,
    enabled: !!rawCharId,
  });

  const { data: activities = [] } = useQuery<PhaseAction[]>({
    queryKey: ["participate-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/participate/${charId}/actions`)).data,
    enabled: !!rawCharId && character?.age != null,
  });

  const { data: availableClubs = [], isLoading: clubsLoading } = useQuery<{ id: string }[]>({
    queryKey: ["participate-clubs", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/participate/${charId}/clubs`)).data,
    enabled: !!rawCharId && character?.age != null,
  });

  const clubCardLoading = !rawCharId || clubInfoLoading || clubsLoading;

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, pendingActionId, isPending } = useActionHandler({
    phase: "participate",
    charId,
    charAge: character?.age,
    popupIcon: "emoji_events",
    extraInvalidate: [["participate-actions", charId]],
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
    },
    onError: () => showPopup("Something went wrong.", "Oops!", "error"),
  });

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

  const hasClub = !!clubInfo?.club;
  const clubsUnlocked = availableClubs.length > 0 || hasClub;
  const generalActivities = activities.filter((a) => !CLUB_ACTION_IDS.has(a.id));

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
          <PhaseHeader title="Participate" icon="emoji_events" backHref="/school" accentColor="#F59E0B" />

          {clubError ? (
            <ErrorState message="Could not load club status." onRetry={() => refetchClub()} />
          ) : clubCardLoading ? (
            <div
              className="animate-pulse rounded-3xl p-5"
              style={{ background: "linear-gradient(135deg,#F5F3FF,#EDE9FE)", border: "1.5px solid rgba(139,92,246,0.15)", minHeight: "88px" }}
            >
              <div className="h-3 w-20 rounded-full bg-violet-200/60" />
              <div className="mt-3 h-5 w-36 rounded-full bg-violet-200/80" />
              <div className="mt-2 h-3 w-48 rounded-full bg-violet-200/50" />
            </div>
          ) : hasClub ? (
            <div
              className="relative overflow-hidden rounded-3xl p-5"
              style={{
                background: "linear-gradient(135deg, #8B5CF6 0%, #6D28D9 50%, #5B21B6 100%)",
                boxShadow: "0 8px 24px -8px rgba(109,40,217,0.35)",
              }}
            >
              <div className="relative z-10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => router.push("/school/participate/club")}
                  className="min-w-0 flex-1 text-left transition-opacity hover:opacity-90"
                >
                  <p className="text-[11px] font-black uppercase tracking-[0.18em] text-purple-200/70">Active Club</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-3xl">{(clubInfo as { club: string; emoji: string }).emoji}</span>
                    <h2 className="truncate text-2xl font-black tracking-tight text-white">
                      {(clubInfo as { club: string }).club}
                    </h2>
                  </div>
                </button>

                <button
                  id="participate-leave-club"
                  type="button"
                  onClick={handleLeaveClub}
                  disabled={leaveClubMutation.isPending}
                  className="shrink-0 rounded-2xl px-4 py-2 text-[12px] font-black tracking-wide transition-all duration-150 active:scale-95 disabled:opacity-50"
                  style={{ background: "rgba(0,0,0,0.20)", color: "#fff", border: "1.5px solid rgba(255,255,255,0.25)" }}
                >
                  {leaveClubMutation.isPending ? "Leaving…" : "Leave"}
                </button>
              </div>
            </div>
          ) : (
            <div
              className="relative overflow-hidden rounded-3xl px-5 py-6"
              style={{
                background: "linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 55%, #DDD6FE 100%)",
                border: "1.5px solid rgba(139,92,246,0.25)",
                boxShadow: "0 6px 24px -6px rgba(109,40,217,0.15), inset 0 1px 0 rgba(255,255,255,0.8)",
              }}
            >
              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-2xl"
                    style={{ background: "rgba(109,40,217,0.10)", border: "1.5px solid rgba(109,40,217,0.20)" }}
                  >
                    {clubsUnlocked ? "🏅" : "🔒"}
                  </div>
                  <div>
                    <p className="text-[15px] font-black tracking-tight text-violet-900">
                      {clubsUnlocked ? "No Club Yet" : "Clubs Locked"}
                    </p>
                    <p className="text-[11px] font-bold text-violet-500/80">
                      {clubsUnlocked ? "Find your people. Join a club." : "Keep aging up — clubs open when you're older."}
                    </p>
                  </div>
                </div>

                {clubsUnlocked && (
                  <button
                    id="participate-join-club"
                    type="button"
                    onClick={() => router.push("/school/participate/clubs")}
                    className="flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-[13px] font-black tracking-wide transition-all duration-200 active:scale-95"
                    style={{
                      background: "linear-gradient(135deg, #6D28D9, #5B21B6)",
                      color: "#fff",
                      boxShadow: "0 6px 16px -4px rgba(109,40,217,0.4)",
                    }}
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    Join
                  </button>
                )}
              </div>
            </div>
          )}

          <ActionList actions={generalActivities} onSelect={handleAction} disabled={isPending} pendingActionId={pendingActionId} idPrefix="participate-action" />
          {generalActivities.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
