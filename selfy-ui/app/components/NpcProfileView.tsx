"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ChoicePicker from "@/app/components/ChoicePicker";
import { ActionList } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { apiClient, resolveAvatarUrl } from "@/lib/apiClient";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";

type Gender = "Male" | "Female" | string;

type NPC = {
  id: string;
  first_name: string;
  last_name: string;
  age: number;
  gender: Gender;
  role: string;
  affection: number;
  trust: number;
  respect: number;
  resentment?: number;
  avatar_url?: string | null;
};

const genderColor = (g: Gender) => (g === "Female" ? "#FF007F" : "#1D4ED8");
const genderTint = (g: Gender) => (g === "Female" ? "rgba(255,0,127,0.08)" : "rgba(29,78,216,0.08)");
const genderDark = (g: Gender) => (g === "Female" ? "#531846" : "#0F172A");
const clampStat = (v: number) => Math.max(0, Math.min(100, v ?? 0));

export default function NpcProfileView({
  npcId,
  backHref,
  headerIcon = "diversity_1",
}: {
  npcId: string;
  backHref: string;
  headerIcon?: string;
}) {
  const router = useRouter();
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: npc, isLoading } = useQuery<NPC>({
    queryKey: ["npc", charId, npcId],
    queryFn: async () => (await apiClient.get(`/character/${charId}/npcs/${npcId}`)).data,
    enabled: !!charId && !!npcId,
    retry: false,
  });

  const { data: actions = [], isLoading: isActionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["npc-actions", charId, npcId, npc?.age, npc?.role],
    queryFn: async () => (await apiClient.get(`/npc/${charId}/${npcId}/actions`)).data,
    enabled: !!charId && !!npcId && !!npc,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } = useActionHandler({
    phase: "npc",
    charId,
    endpoint: `/npc/${charId}/${npcId}/interact`,
    popupIcon: headerIcon,
    extraInvalidate: [
      ["npc", charId, npcId],
      ["npcs", charId],
      ["npc-actions", charId, npcId],
    ],
    onSuccess: (data) => {
      if (data.deleted || (data.unfriend && backHref === "/social")) {
        router.replace(backHref);
      }
    },
  });

  if (isLoading || !charId) {
    return <LoadingScreen />;
  }

  if (!npc) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-5">
          <div className="w-full rounded-3xl border border-slate-100 bg-white px-6 py-10 text-center shadow-xs">
            <span className="mb-3 block text-4xl">✂️</span>
            <p className="text-[15px] font-black text-slate-800">Person not found.</p>
            <p className="mt-1 text-[12px] font-semibold text-slate-400">
              Looks like this connection isn&apos;t in your circle anymore.
            </p>
            <Link href={backHref} className="mt-5 inline-block">
              <button
                type="button"
                className="rounded-2xl bg-primary px-5 py-2.5 text-[12px] font-black uppercase tracking-widest text-white shadow-sm transition-all active:scale-95"
              >
                Go Back
              </button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const accent = genderColor(npc.gender);
  const darkText = genderDark(npc.gender);
  const roleLabel = npc.role.replaceAll("_", " ");
  const showResentment = npc.role === "Ex" || (npc.resentment ?? 0) >= 65;

  const statRows = [
    { label: "Affection", value: clampStat(npc.affection), color: accent },
    { label: "Trust", value: clampStat(npc.trust), color: accent },
    { label: "Respect", value: clampStat(npc.respect), color: accent },
    ...(showResentment
      ? [{ label: "Resentment", value: clampStat(npc.resentment ?? 0), color: "#EF4444" }]
      : []),
  ];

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
          <PhaseHeader title={roleLabel} icon={headerIcon} backHref={backHref} accentColor={accent} />

          <section className="rounded-[24px] border border-slate-100 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-4">
              <div
                className="flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-[20px]"
                style={{ background: genderTint(npc.gender), border: `1.5px solid ${accent}20` }}
              >
                {npc.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={resolveAvatarUrl(npc.avatar_url)} alt={`${npc.first_name} avatar`} className="h-full w-full object-cover" />
                ) : (
                  <span className="material-symbols-outlined text-[38px]" style={{ color: accent }}>
                    person
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[20px] font-black tracking-tight" style={{ color: darkText }}>
                  {`${npc.first_name} ${npc.last_name}`.trim()}
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">Age {npc.age}</p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {statRows.map((stat) => (
                <div key={stat.label}>
                  <div className="mb-1.5 flex items-center justify-between text-[9px] font-black uppercase tracking-widest">
                    <span style={{ color: darkText }}>{stat.label}</span>
                    <span style={{ color: stat.color }}>{stat.value}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${stat.value}%`, background: stat.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <ActionList actions={actions} onSelect={handleAction} disabled={isPending} idPrefix="npc-action" />

          {!isActionsLoading && actions.length === 0 && (
            <div className="rounded-3xl border border-slate-100 bg-white px-4 py-8 text-center text-[13px] font-bold text-slate-400 shadow-xs">
              No interactions available right now.
            </div>
          )}

          {actions.length === 0 && <div className="pb-6" />}
        </main>
      </div>
    </>
  );
}
