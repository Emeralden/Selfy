"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Header from "@/app/components/Header";
import ChoicePicker from "@/app/components/ChoicePicker";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { apiClient } from "@/lib/apiClient";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";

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

function genderColor(gender: Gender): string {
  return gender === "Female" ? "#FF007F" : "#1D4ED8";
}

function genderTint(gender: Gender): string {
  return gender === "Female" ? "rgba(255,0,127,0.08)" : "rgba(29,78,216,0.08)";
}

function genderDark(gender: Gender): string {
  return gender === "Female" ? "#531846" : "#0F172A";
}

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value ?? 0));
}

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
    queryKey: ["npc-actions", charId, npcId, npc?.age],
    queryFn: async () => (await apiClient.get(`/npc/${charId}/${npcId}/actions`)).data,
    enabled: !!charId && !!npcId && !!npc,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } =
    useActionHandler({
      phase:           "npc",
      charId,
      endpoint:        `/npc/${charId}/${npcId}/interact`,
      popupIcon:       headerIcon,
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
    return (
      <div className="flex h-dvh items-center justify-center bg-[#FAFBFF]">
        <h1 className="animate-pulse text-xl font-black text-primary">Loading...</h1>
      </div>
    );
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
    { label: "Trust",     value: clampStat(npc.trust),     color: accent },
    { label: "Respect",   value: clampStat(npc.respect),   color: accent },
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
          <header className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/70 px-5 py-3 shadow-sm backdrop-blur-xl">
            <div className="absolute inset-0 bg-linear-to-br from-white/40 via-transparent to-slate-100/40" />
            <div className="relative flex items-center justify-center">
              <Link href={backHref} className="absolute left-0">
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/10 bg-primary/5 shadow-inner transition-all duration-150 hover:bg-white active:scale-95"
                >
                  <span className="material-symbols-outlined text-on-surface-variant">arrow_back</span>
                </button>
              </Link>

              <div className="min-w-0 px-12 text-center">
                <h1 className="truncate text-2xl font-black tracking-tight text-slate-800/95">
                  {roleLabel}
                </h1>
              </div>

              <div
                className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-2xl shadow-inner"
                style={{ background: genderTint(npc.gender), border: `1px solid ${accent}18` }}
              >
                <span className="material-symbols-outlined text-lg" style={{ color: accent }}>
                  {headerIcon}
                </span>
              </div>
            </div>
          </header>

          <section className="rounded-[24px] border border-slate-100 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-4">
              <div
                className="flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-[20px]"
                style={{ background: genderTint(npc.gender), border: `1.5px solid ${accent}20` }}
              >
                {npc.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={npc.avatar_url}
                    alt={`${npc.first_name} avatar`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="material-symbols-outlined text-[38px]" style={{ color: accent }}>
                    person
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  className="truncate text-[20px] font-black tracking-tight"
                  style={{ color: darkText }}
                >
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

          {actions.length > 0 && (
            <div className="flex flex-col gap-3 pb-6">
              {actions.map((action) => {
                const t = THEME_MAP[action.theme] ?? DEFAULT_THEME;
                return (
                  <button
                    key={action.id}
                    id={`npc-action-${action.id}`}
                    type="button"
                    onClick={() => handleAction(action)}
                    disabled={isPending}
                    className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl px-4 py-4 transition-all duration-200 active:scale-[0.98] disabled:opacity-60"
                    style={{
                      background: t.bg,
                      boxShadow: `0 4px 20px -4px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.8)`,
                      border: `1.5px solid ${t.color}22`,
                    }}
                  >
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-110 group-active:scale-90"
                      style={{ background: `${t.color}18`, border: `1.5px solid ${t.color}30` }}
                    >
                      {action.emoji}
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <p className="truncate text-[15px] font-black tracking-tight text-slate-800">
                        {action.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-400">
                        {action.description}
                      </p>
                    </div>
                    <span
                      className="material-symbols-outlined text-[20px] transition-transform duration-200 group-hover:translate-x-0.5"
                      style={{ color: `${t.color}99` }}
                    >
                      chevron_right
                    </span>
                  </button>
                );
              })}
            </div>
          )}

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
