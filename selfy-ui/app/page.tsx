"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "./components/Header";
import ErrorState from "./components/ErrorState";
import { useCharacterStore } from "./store/useCharacterStore";
import { apiClient, resolveAvatarUrl } from "@/lib/apiClient";
import { syncOutcomeToCache } from "@/lib/querySync";
import { usePopupStore } from "./store/usePopupStore";
import { getStageMeta, getStageRoute, getSchoolStageLabel } from "@/lib/stageMeta";

type LifeEvent = {
  id: string;
  age: number;
  text: string;
};

export default function Page() {
  const queryClient   = useQueryClient();
  const charId        = useCharacterStore((s) => s.charId);

  const router        = useRouter();
  const justBorn      = useCharacterStore((s) => s.justBorn);
  const clearJustBorn = useCharacterStore((s) => s.clearJustBorn);
  const [prevRoute, setPrevRoute] = useState<string | null>(null);
  const timelineRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("selfy_prev_game_route");
    if (stored && !["/", "/login", "/register", "/new-life"].includes(stored)) {
      setPrevRoute(stored);
    } else {
      setPrevRoute(null);
    }
  }, []);

  useEffect(() => {
    if (justBorn) {
      clearJustBorn();
    }
  }, [justBorn, clearJustBorn]);

  const authUser = queryClient.getQueryData<{ active_character_id: string | null }>(["authMe"]);
  const CHAR_ID  = charId ?? authUser?.active_character_id ?? "";

  const { data: character, isLoading: isCharacterLoading, isError: isCharError, refetch: refetchChar } = useQuery<any>({
    queryKey: ['character', CHAR_ID],
    queryFn: async () => {
      const res = await apiClient.get(`/character/${CHAR_ID}`);
      return res.data;
    },
    enabled: !!CHAR_ID,
  });

  const { data: events = [], isLoading: isEventsLoading, isError: isEventsError, refetch: refetchEvents } = useQuery<LifeEvent[]>({
    queryKey: ['events', CHAR_ID],
    queryFn: async () => {
      const res = await apiClient.get(`/character/${CHAR_ID}/events`);
      return res.data;
    },
    enabled: !!CHAR_ID,
  });

  const ages = useMemo(() => {
    const timelineAges = new Set<number>(events.map((event) => event.age));
    if (character) {
      timelineAges.add(character.age);
    }

    return [...timelineAges].sort((a: number, b: number) => b - a);
  }, [character, events]);

  const getEventsForAge = (age: number) =>
    events.filter((event) => event.age === age);

  const [agingOverlay, setAgingOverlay] = useState(false);

  const ageUpMutation = useMutation({
    mutationFn: async () => {
      if (!character) throw new Error("Character has not loaded yet.");
      const res = await apiClient.patch(`/life/${character.id}/age_up`);
      return res.data;
    },
    onMutate: () => setAgingOverlay(true),
    onSuccess: (data) => {
      // Write to cache instantly — zero redundant refetch wait.
      syncOutcomeToCache(queryClient, CHAR_ID, data);
      // Mark phase/NPC queries stale lazily (refetch only when user visits those pages).
      queryClient.invalidateQueries({
        predicate: (q) => !['authMe', 'character', 'events'].includes(String(q.queryKey[0])),
        refetchType: 'none',
      });

      // Close overlay — data is already visible, and scroll timeline to show the new year.
      setAgingOverlay(false);
      timelineRef.current?.scrollTo({ top: 0, behavior: "smooth" });

      if (data.scenarios?.length > 0) {
        usePopupStore.getState().enqueueScenarios(data.scenarios);
      }
    },
    onError: (err: any) => {
      setAgingOverlay(false);
      const detail = err?.response?.data?.detail || "Couldn't age up right now — please try again.";
      usePopupStore.getState().showPopup(String(detail), "Hold up ✋", "warning");
    },
  });

  const isAgingUp = agingOverlay;

  const handleAgeUp = () => {
    ageUpMutation.mutate();
  };

  if (isCharError || isEventsError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState
          message="Couldn't load your character data."
          onRetry={() => {
            refetchChar();
            refetchEvents();
          }}
        />
      </div>
    );
  }

  if (isCharacterLoading || isEventsLoading || !character) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <h1 className="animate-pulse text-xl font-black text-primary">Loading...</h1>
      </div>
    );
  }
  

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header/>

      {/* ── Aging overlay — matches popup blur exactly ──────────────────── */}
      {isAgingUp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center age-up-overlay"
          style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
        >
          <div className="absolute inset-0 bg-slate-950/30 vignette-overlay" />
          <div className="relative">
            <svg className="h-12 w-12 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        </div>
      )}

      <div className="mx-auto flex min-h-16 w-full max-w-2xl items-center justify-between gap-3 px-6 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 overflow-hidden items-center justify-center rounded-xl bg-white border border-primary/20 shadow-sm shrink-0">
            {character.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveAvatarUrl(character.avatar_url)} alt="Avatar" className="h-full w-full object-contain scale-[1.25] translate-y-[6px]" />
            ) : (
              <span className="material-symbols-outlined text-2xl text-primary">account_circle</span>
            )}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xl font-extrabold leading-tight tracking-tight text-on-surface">
              {`${character.first_name} ${character.last_name}`}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase leading-tight tracking-wider text-slate-600">
                {character.stage}
              </span>
              {(() => {
                const tags: string[] = Array.isArray(character.tags) ? character.tags : [];
                const locMap: Record<string, string> = {
                  NRI_US: "🇺🇸 US NRI",
                  NRI_CA: "🇨🇦 CA NRI",
                  NRI_UK: "🇬🇧 UK NRI",
                  NRI_UAE: "🇦🇪 UAE NRI",
                  City_Bengaluru: "💻 Bengaluru",
                  City_Mumbai: "🎬 Mumbai",
                  City_Delhi: "🏛️ Delhi NCR",
                };
                const match = ["NRI_US", "NRI_CA", "NRI_UK", "NRI_UAE", "City_Bengaluru", "City_Mumbai", "City_Delhi"].find((t) => tags.includes(t));
                if (!match) return null;
                return (
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-indigo-700 border border-indigo-100">
                    {locMap[match]}
                  </span>
                );
              })()}
              {(() => {
                const tags: string[] = Array.isArray(character.tags) ? character.tags : [];
                const f = Number(character.game_state?.counters?.followers ?? 0);
                const showFollowers = tags.includes("Creator_Active") || tags.includes("Influencer") || tags.includes("Verified_Creator") || f > 0;
                const fmt = f >= 1_000_000 ? `${(f / 1_000_000).toFixed(1)}M` : f >= 1_000 ? `${(f / 1_000).toFixed(1)}K` : String(f);
                const verified = tags.includes("Verified_Creator");
                const cancelled = tags.includes("Cancelled");
                const dietMap: Record<string, string> = {
                  Diet_Pure_Veg: "🥗 Veg",
                  Diet_High_Protein: "🍗 Protein",
                  Diet_Street_Junk: "🥟 Street",
                };
                const activeDiet = Object.keys(dietMap).find((t) => tags.includes(t));
                return (
                  <>
                    {showFollowers && (
                      <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-pink-700 border border-pink-200">
                        {verified ? "✅" : "📱"} {fmt}
                      </span>
                    )}
                    {cancelled && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-rose-700 border border-rose-200">
                        🔥 Cancelled
                      </span>
                    )}
                    {activeDiet && (
                      <span className="rounded-full bg-lime-50 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-lime-700 border border-lime-200">
                        {dietMap[activeDiet]}
                      </span>
                    )}
                  </>
                );
              })()}
              {["Ward Corporator", "MLA (State Assembly)", "Chief Minister", "Prime Minister"].includes(character.job_title ?? "") && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-amber-800 border border-amber-200">
                  🗳️ {Number(character.game_state?.counters?.political_approval ?? 55)}%
                </span>
              )}
              {(() => {
                const tags: string[] = Array.isArray(character.tags) ? character.tags : [];
                const val = Number(character.game_state?.counters?.startup_valuation ?? 0);
                if (!tags.includes("Startup_Founder") || val <= 0) return null;
                const fmt = val >= 10_000_000 ? `₹${(val / 10_000_000).toFixed(1)}Cr` : `₹${Math.round(val / 100_000)}L`;
                return (
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-violet-700 border border-violet-200">
                    {val >= 500_000_000 ? "🦄" : "🚀"} {fmt}
                  </span>
                );
              })()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 text-right">
            <div className="h-4 w-px bg-outline-variant" />
            <span className="text-xl font-black tracking-tight text-primary shrink-0">
              {`₹${new Intl.NumberFormat("en-IN").format(Number(character.cash ?? 0))}`}
            </span>
          </div>
        </div>
      </div>

      <main ref={timelineRef} className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-6 overflow-y-auto px-6 py-6">
        {(() => {
          const tags: string[] = Array.isArray(character.tags) ? character.tags : [];
          const condMap: Record<string, string> = {
            Cond_Acne: "🧴 Acne",
            Cond_Addiction: "🥃 Addiction",
            Cond_Alien_Hand: "🖐️ Alien Hand",
            Cond_Allergies: "🤧 Allergies",
            Cond_Alzheimers: "🧠 Alzheimer's",
            Cond_Anxiety: "😰 Anxiety",
            Cond_Arthritis: "🦴 Arthritis",
            Cond_Asthma: "🌫️ Asthma",
            Cond_Bipolar: "🎭 Bipolar",
            Cond_Bunions: "🦶 Bunions",
            Cond_Cancer: "🎗️ Cancer",
            Cond_Chicken_Pox: "🔴 Chicken Pox",
            Cond_Critical_Illness: "🚨 Critical Illness",
            Cond_Dengue: "🦟 Dengue",
            Cond_Depression: "🌧️ Depression",
            Cond_Diabetes: "🩺 Diabetes",
            Cond_Eating_Disorder: "🍽️ Eating Disorder",
            Cond_ED: "⚕️ ED",
            Cond_Epilepsy: "⚡ Epilepsy",
            Cond_Fish_Odor: "🐟 Fish Odor",
            Cond_Flu: "🤒 Flu",
            Cond_Food_Poisoning: "🤢 Food Poisoning",
            Cond_Hernia: "🩹 Hernia",
            Cond_High_BP: "💓 High BP",
            Cond_Insomnia: "🌙 Insomnia",
            Cond_Jaundice: "🟡 Jaundice",
            Cond_Kidney_Stones: "🪨 Kidney Stones",
            Cond_Menopause: "🌡️ Menopause",
            Cond_Migraine: "🤕 Migraine",
            Cond_Rabies: "🦇 Rabies",
            Cond_Ringworm: "⭕ Ringworm",
            Cond_Tapeworm: "🪱 Tapeworm",
            Cond_Vertigo: "🌀 Vertigo",
            Cond_Walking_Corpse: "🧟 Walking Corpse",
          };
          const activeConds = tags.filter((t) => t.startsWith("Cond_"));
          if (activeConds.length === 0) return null;
          return (
            <Link
              href="/lifestyle"
              className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 shadow-xs transition active:scale-[0.99]"
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 mr-1">
                Health Alert:
              </span>
              {activeConds.map((c) => (
                <span
                  key={c}
                  className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700 border border-rose-200"
                >
                  {condMap[c] ?? c.replace(/^Cond_/, "").replace(/_/g, " ")}
                </span>
              ))}
            </Link>
          );
        })()}
        {ages.map((age: number) => {
          const isCurrent = age === character.age; 
          
          return (
            <div key={age} className="rounded-4xl py-4">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-6 w-2 rounded-full ${isCurrent ? 'bg-primary shadow-[0_0_12px_rgba(109,40,217,0.4)]' : 'bg-slate-300'}`} />
                  <span className={`text-sm font-black uppercase tracking-widest ${isCurrent ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                    Year {age}
                  </span>
                </div>
                
                {isCurrent && (
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                    Current
                  </span>
                )}
              </div>
              <div className="ml-3 space-y-3 border-l-2 border-slate-100 pl-6">
                {getEventsForAge(age).map((event: LifeEvent) => (
                  <div key={event.id} className="flex items-start gap-2 py-1.5">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${isCurrent ? 'bg-primary' : 'bg-slate-300'}`} />
                    <p className={`text-sm leading-snug ${isCurrent ? 'text-on-surface/80' : 'text-on-surface/60'}`}>
                      {event.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </main>

      <div className="relative w-full shrink-0 border-t border-outline-variant bg-white px-6 pb-6 pt-4 shadow-[0_-12px_40px_rgba(0,0,0,0.05)]">
        <div className="mx-auto max-w-2xl">

          {/* Back button — absolute above panel top-right, zero layout impact */}
          {prevRoute && (
            <button
              type="button"
              onClick={() => router.push(prevRoute)}
              className="absolute -top-7 right-0 flex items-center gap-1 rounded-tl-xl border border-b-0 border-r-0 border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 transition-all hover:text-slate-800 active:scale-95"
              aria-label="Go back"
            >
              <span className="material-symbols-outlined text-[13px]">arrow_back</span>
              Back
            </button>
          )}

          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className={`flex items-center gap-2 rounded-xl border bg-white px-2.5 py-2 shadow-sm transition-colors ${character.joy <= 20 ? "border-rose-200" : "border-slate-100"}`}>
              <div className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-joy/15">
                <span className="text-xs">🎈</span>
              </div>
              <div className="grow">
                <div className="mb-0.5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">
                    Joy
                  </span>
                  <span className={`text-[9px] font-bold ${character.joy <= 20 ? "text-rose-600 animate-pulse" : "text-joy"}`}>
                    {`${character.joy}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full bg-joy shadow-[0_0_8px_rgba(255,107,0,0.4)] transition-[width] duration-500 ease-out ${character.joy <= 20 ? "animate-pulse" : ""}`}
                    style={{ width: `${character.joy}%`}}
                  />
                </div>
              </div>
            </div>

            <div className={`flex items-center gap-2 rounded-xl border bg-white px-2.5 py-2 shadow-sm transition-colors ${character.savvy <= 20 ? "border-rose-200" : "border-slate-100"}`}>
              <div className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-savvy/15">
                <span className="text-xs">🕶️</span>
              </div>
              <div className="grow">
                <div className="mb-0.5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">
                    Savvy
                  </span>
                  <span className={`text-[9px] font-bold ${character.savvy <= 20 ? "text-rose-600 animate-pulse" : "text-savvy"}`}>
                    {`${character.savvy}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full bg-savvy shadow-[0_0_8px_rgba(0,200,0,0.4)] transition-[width] duration-500 ease-out ${character.savvy <= 20 ? "animate-pulse" : ""}`}
                    style={{ width:`${character.savvy}%`}}
                  />
                </div>
              </div>
            </div>

            <div className={`flex items-center gap-2 rounded-xl border bg-white px-2.5 py-2 shadow-sm transition-colors ${character.mind <= 20 ? "border-rose-200" : "border-slate-100"}`}>
              <div className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-mind/15">
                <span className="text-xs">🧠</span>
              </div>
              <div className="grow">
                <div className="mb-0.5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">
                    Mind
                  </span>
                  <span className={`text-[9px] font-bold ${character.mind <= 20 ? "text-rose-600 animate-pulse" : "text-mind"}`}>
                    {`${character.mind}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full bg-mind shadow-[0_0_8px_rgba(29,78,216,0.4)] transition-[width] duration-500 ease-out ${character.mind <= 20 ? "animate-pulse" : ""}`}
                    style={{ width:`${character.mind}%`}}
                  />
                </div>
              </div>
            </div>

            <div className={`flex items-center gap-2 rounded-xl border bg-white px-2.5 py-2 shadow-sm transition-colors ${character.appeal <= 20 ? "border-rose-200" : "border-slate-100"}`}>
              <div className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-appeal/15">
                <span className="text-xs">🪞</span>
              </div>
              <div className="grow">
                <div className="mb-0.5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">
                    Appeal
                  </span>
                  <span className={`text-[9px] font-bold ${character.appeal <= 20 ? "text-rose-600 animate-pulse" : "text-appeal"}`}>
                    {`${character.appeal}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full bg-appeal shadow-[0_0_8px_rgba(255,0,127,0.4)] transition-[width] duration-500 ease-out ${character.appeal <= 20 ? "animate-pulse" : ""}`}
                    style={{ width:`${character.appeal}%`}}
                  />
                </div>
              </div>
            </div>

            <div className={`col-span-2 flex items-center gap-2 rounded-xl border px-2.5 py-2 shadow-sm transition-colors ${character.body <= 20 ? "border-rose-300 bg-rose-50/50 ring-1 ring-rose-300/60" : "border-slate-100 bg-white"}`}>
              <div className={`shrink-0 flex h-7 w-7 items-center justify-center rounded-full ${character.body <= 20 ? "bg-rose-200/70 animate-pulse" : "bg-body/15"}`}>
                <span className="text-xs">💪</span>
              </div>
              <div className="grow">
                <div className="mb-0.5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">
                    Body
                  </span>
                  <span className="flex items-center gap-1.5">
                    {character.body <= 20 && (
                      <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[8px] font-black uppercase tracking-wider text-white animate-pulse">
                        Low
                      </span>
                    )}
                    <span className={`text-[9px] font-bold ${character.body <= 20 ? "text-rose-600 animate-pulse" : "text-body"}`}>
                      {`${character.body}%`}
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full shadow-[0_0_8px_rgba(255,36,0,0.4)] transition-[width] duration-500 ease-out ${character.body <= 20 ? "bg-rose-600 animate-pulse" : "bg-body"}`}
                    style={{ width:`${character.body}%`}}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex h-36 gap-3 items-stretch">
            <div className="flex w-[30%] flex-col gap-2">
              <Link
                href="/self"
                className="group flex flex-1 w-full flex-col items-center justify-center rounded-2xl border border-joy/10 bg-linear-to-b from-joy/5 to-white py-2 shadow-lg shadow-joy/5 transition-all active:scale-95"
              >
                <div className="flex h-8 w-8 items-center justify-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-joy">favorite</span>
                </div>
                <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant leading-none">
                  Self
                </span>
              </Link>

              <Link
                href="/social"
                className="group flex flex-1 w-full flex-col items-center justify-center rounded-2xl border border-appeal/10 bg-linear-to-b from-appeal/5 to-white py-2 shadow-lg shadow-appeal/5 transition-all active:scale-95"
              >
                <div className="flex h-8 w-8 items-center justify-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-appeal">diversity_1</span>
                </div>
                <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant leading-none">
                  Social
                </span>
              </Link>
            </div>

            <div className="flex h-full grow items-center justify-center">
              <button
                type="button"
                onClick={handleAgeUp}
                disabled={isAgingUp}
                className="group flex h-28 w-full flex-col items-center justify-center gap-1 rounded-4xl bg-linear-to-b from-[#8B5CF6] to-primary px-4 text-white shadow-md transition-all duration-300 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAgingUp ? (
                  <>
                    <span className="text-xl font-black tracking-tight text-white/80">
                      {`Year ${character.age + 1}`}
                    </span>
                    <span className="material-symbols-outlined text-2xl animate-spin text-white/80">
                      progress_activity
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-xl font-black tracking-tight text-white">
                      {`Year ${character.age + 1}`}
                    </span>
                    <span className="material-symbols-outlined text-2xl font-bold text-white transition-transform group-hover:translate-x-1">
                      arrow_forward
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="flex w-[30%] flex-col gap-2">
              {(() => {
                const stageRoute = getStageRoute(character?.stage ?? "");
                const hasRoute   = stageRoute !== "#";
                const stageInfo  = getSchoolStageLabel(character?.stage ?? "", character?.age, character?.tags, character?.job_title);
                const inner = (
                  <>
                    <div className="flex h-8 w-8 items-center justify-center">
                      <span aria-hidden="true" className={`material-symbols-outlined text-xl ${hasRoute ? "text-savvy" : "text-slate-400"}`}>
                        {stageInfo.icon}
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      {stageInfo.label.split(" ").map((word, i) => (
                        <span key={i} className={`text-[9px] font-black uppercase tracking-widest leading-none ${hasRoute ? "text-on-surface-variant" : "text-slate-400"}`}>
                          {word}
                        </span>
                      ))}
                      {!hasRoute && (
                        <span className="mt-0.5 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-slate-500 leading-none">
                          Age 3+
                        </span>
                      )}
                    </div>
                  </>
                );
                return hasRoute ? (
                  <Link
                    href={stageRoute}
                    className="group flex flex-1 w-full flex-col items-center justify-center rounded-2xl border border-savvy/10 bg-linear-to-b from-savvy/5 to-white py-2 shadow-lg shadow-savvy/5 transition-all active:scale-95"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div
                    aria-disabled="true"
                    title="Unlocks at Age 3"
                    className="flex flex-1 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 py-2 opacity-60 cursor-not-allowed"
                  >
                    {inner}
                  </div>
                );
              })()}

              <Link
                href="/lifestyle"
                className="group flex flex-1 w-full flex-col items-center justify-center rounded-2xl border border-mind/10 bg-linear-to-b from-mind/5 to-white py-2 shadow-lg shadow-mind/5 transition-all active:scale-95"
              >
                <div className="flex h-8 w-8 items-center justify-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-mind">casino</span>
                </div>
                <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant leading-none">
                  Lifestyle
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
