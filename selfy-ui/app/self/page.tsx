"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import { useCharacterStore } from "../store/useCharacterStore";
import { usePopupStore } from "../store/usePopupStore";
import { apiClient, resolveAvatarUrl } from "@/lib/apiClient";

export interface SkillOption {
  id: string;
  label: string;
  emoji: string;
  description: string;
  enrolled: boolean;
}

export interface SkillCategory {
  id: string;
  label: string;
  emoji: string;
  theme: string;
  description: string;
  min_age: number;
  unlocked: boolean;
  lock_reason: string | null;
  options: SkillOption[];
}

export interface ActiveSkill {
  category_id: string;
  option_id: string;
  label: string;
  emoji: string;
  category_label: string;
  theme: string;
  level: number;
  max_level: number;
}

interface SkillsCatalogResponse {
  min_age: number;
  max_active: number;
  unlocked: boolean;
  requires_parent_permission: boolean;
  at_capacity: boolean;
  active_skills: ActiveSkill[];
  categories: SkillCategory[];
}

interface SkillMutationResponse {
  approved?: boolean;
  ok?: boolean;
  level?: number;
  title: string;
  body: string;
  icon?: string;
}

// ── Theme map (same pattern as school) ───────────────────────────────────────
import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";


// ── Marital status emoji hint ────────────────────────────────────────────────
function maritalIcon(status: string): string {
  if (status === "Married")           return "favorite";
  if (status === "In a Relationship") return "favorite";
  if (status === "Divorced")          return "heart_broken";
  if (status === "Widowed")           return "candle";
  return "person";
}

import { getStageMeta } from "@/lib/stageMeta";
import ErrorState from "../components/ErrorState";

export default function SelfPage() {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);
  const [activeSkillCat, setActiveSkillCat] = useState<SkillCategory | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [showRename, setShowRename] = useState(false);
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");

  const [confirmDropId, setConfirmDropId] = useState<string | null>(null);

  // ── Character data (re-uses dashboard's cached query) ────────────────────
  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  // ── Skills catalog, active skills & unlock state from selfy-engine via selfy-api ────
  const { data: skillsCatalog, isLoading: isSkillsLoading } = useQuery<SkillsCatalogResponse>({
    queryKey: ["self-skills", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/self/${charId}/skills`)).data,
    enabled: !!charId && character?.age != null,
  });

  const handleSkillError = (err: Error) => {
    const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
    showPopup(detail ?? "Something went wrong.", "Oops!", "error");
  };

  const refreshSkillsAndEvents = () => {
    queryClient.invalidateQueries({ queryKey: ["self-skills", charId] });
    queryClient.invalidateQueries({ queryKey: ["events", charId] });
  };

  const enrollMutation = useMutation<SkillMutationResponse, Error, { category_id: string; option_id: string }>({
    mutationFn: async (body) => (await apiClient.post(`/self/${charId}/skills/enroll`, body)).data,
    onSuccess: (res) => {
      setActiveSkillCat(null);
      setSelectedOptionId(null);
      showPopup(res.body, res.title, res.icon ?? "school");
      refreshSkillsAndEvents();
    },
    onError: handleSkillError,
  });

  const effortMutation = useMutation<SkillMutationResponse, Error, { category_id: string; option_id: string }>({
    mutationFn: async (body) => (await apiClient.post(`/self/${charId}/skills/effort`, body)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "bolt");
      refreshSkillsAndEvents();
    },
    onError: handleSkillError,
  });

  const dropMutation = useMutation<SkillMutationResponse, Error, { category_id: string; option_id: string }>({
    mutationFn: async (body) => (await apiClient.post(`/self/${charId}/skills/drop`, body)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "remove_circle_outline");
      refreshSkillsAndEvents();
    },
    onError: handleSkillError,
  });

  const renameMutation = useMutation<any, Error, { first_name: string; last_name: string }>({
    mutationFn: async (body) => (await apiClient.post(`/v3/${charId}/profile/rename`, body)).data,
    onSuccess: (res) => {
      setShowRename(false);
      if (res?.body || res?.title) {
        showPopup(res.body || res.title, res.title || "Name Updated!", res.icon ?? "badge");
      }
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["events", charId] });
      queryClient.invalidateQueries({ queryKey: ["net-worth", charId] });
    },
    onError: handleSkillError,
  });

  const isSkillMutating = enrollMutation.isPending || effortMutation.isPending || dropMutation.isPending;

  const openSkillModal = (cat: SkillCategory) => {
    setActiveSkillCat(cat);
    setSelectedOptionId(null);
  };

  const closeSkillModal = () => {
    if (enrollMutation.isPending) return;
    setActiveSkillCat(null);
    setSelectedOptionId(null);
  };

  useEffect(() => {
    if (!activeSkillCat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !enrollMutation.isPending) {
        setActiveSkillCat(null);
        setSelectedOptionId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeSkillCat, enrollMutation.isPending]);

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load your profile." onRetry={() => refetch()} />
      </div>
    );
  }

  // ── Loading ──────────────────────────────────────────────────────────────
  if (isLoading || !character) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <h1 className="animate-pulse text-xl font-black text-primary">Loading...</h1>
      </div>
    );
  }

  // ── Gender-based colour palette ───────────────────────────────────────────
  // Appeal (#FF007F) for Female  ·  Mind (#1D4ED8) for Male
  const isFemale = character.gender === "Female";

  const heroBg   = isFemale
    ? "linear-gradient(135deg, #9D174D 0%, #DB2777 45%, #FF007F 100%)"
    : "linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 50%, #3B82F6 100%)";
  const heroGlow = isFemale
    ? "0 8px 32px -8px rgba(219,39,119,0.45)"
    : "0 8px 32px -8px rgba(29,78,216,0.45)";
  const blob1    = isFemale
    ? "radial-gradient(circle, rgba(255,182,193,0.35), transparent 70%)"
    : "radial-gradient(circle, rgba(147,197,253,0.35), transparent 70%)";
  const blob2    = isFemale
    ? "radial-gradient(circle, rgba(251,113,133,0.25), transparent 70%)"
    : "radial-gradient(circle, rgba(96,165,250,0.25), transparent 70%)";

  const genderEmoji   = isFemale ? "♀️" : "♂️";
  const location      = [character.state, character.country].filter(Boolean).join(", ");
  const showMarital   = character.age >= 18 && !!character.marital_status;

  // Frosted glass style — shared across pills and chips in hero card
  const frosted = {
    background:   "rgba(255,255,255,0.15)",
    border:       "1px solid rgba(255,255,255,0.25)",
    backdropFilter: "blur(10px)",
  } as React.CSSProperties;

  const skillCategories = skillsCatalog?.categories ?? [];
  const activeSkills = skillsCatalog?.active_skills ?? [];
  const maxActiveSkills = skillsCatalog?.max_active ?? 3;
  const isSkillsUnlocked = skillsCatalog?.unlocked ?? false;
  const requiresParentPermission = skillsCatalog?.requires_parent_permission ?? false;
  const atCapacity = skillsCatalog?.at_capacity ?? false;
  const activeTheme = activeSkillCat ? (THEME_MAP[activeSkillCat.theme] ?? DEFAULT_THEME) : null;

  return (
    <>
      {/* ── Skill Picker Modal — frosted-glass picker matching ChoicePicker shell ── */}
      {activeSkillCat && activeTheme && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-6"
          style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
          onClick={closeSkillModal}
        >
          <div className="vignette-overlay absolute inset-0 bg-slate-950/30" />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Choose ${activeSkillCat.label}`}
            onClick={(e) => e.stopPropagation()}
            className={[
              "relative z-10 flex w-full max-w-sm flex-col overflow-hidden",
              "rounded-4xl border border-white/60",
              "bg-white/90 backdrop-blur-2xl",
              "shadow-[0_32px_80px_-12px_rgba(0,0,0,0.25),0_0_0_1px_rgba(255,255,255,0.5)_inset]",
              "animate-in zoom-in-95 fade-in duration-200",
            ].join(" ")}
          >
            <div className="h-1 w-full rounded-t-4xl" style={{ background: activeTheme.color }} />

            <button
              type="button"
              onClick={closeSkillModal}
              aria-label="Close skill picker"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100/80 text-slate-500 transition hover:bg-slate-200/80 active:scale-95"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            <div className="px-6 pt-6 pb-4">
              <div className="mb-3 flex justify-center">
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl shadow-inner"
                  style={{ background: activeTheme.bg, border: `1.5px solid ${activeTheme.color}30` }}
                >
                  <span className="text-[28px] leading-none">{activeSkillCat.emoji}</span>
                </div>
              </div>
              <h3 className="text-center text-[22px] font-black leading-tight tracking-tight text-slate-800">
                {activeSkillCat.label}
              </h3>
              <p className="mt-1 text-center text-[12px] font-semibold text-slate-500">
                {activeSkillCat.description}
              </p>
            </div>

            <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto px-5 pb-4">
              <div
                className="mb-1 h-px w-full shrink-0"
                style={{ background: "linear-gradient(to right, transparent, #E2E8F0, transparent)" }}
              />
              {activeSkillCat.options.map((opt) => {
                const isSelected = selectedOptionId === opt.id;
                const disabledOpt = opt.enrolled || atCapacity;
                return (
                  <button
                    key={opt.id}
                    id={`skill-option-${activeSkillCat.id}-${opt.id}`}
                    type="button"
                    disabled={disabledOpt || isSkillMutating}
                    onClick={() => setSelectedOptionId(isSelected ? null : opt.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all duration-150 ${
                      disabledOpt ? "cursor-default opacity-60" : "active:scale-[0.98]"
                    }`}
                    style={
                      isSelected
                        ? {
                            background: activeTheme.bg,
                            borderColor: `${activeTheme.color}55`,
                            boxShadow: `0 4px 14px -4px ${activeTheme.glow}`,
                          }
                        : {
                            background: "rgba(255,255,255,0.8)",
                            borderColor: "#E2E8F0",
                          }
                    }
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl"
                      style={{
                        background: isSelected ? `${activeTheme.color}20` : "#F1F5F9",
                        border: `1px solid ${isSelected ? `${activeTheme.color}35` : "#E2E8F0"}`,
                      }}
                    >
                      {opt.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-black tracking-tight text-slate-800">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{opt.description}</p>
                    </div>
                    {opt.enrolled ? (
                      <span
                        className="shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black"
                        style={{ background: `${activeTheme.color}18`, color: activeTheme.color }}
                      >
                        Active
                      </span>
                    ) : (
                      <span
                        className="material-symbols-outlined shrink-0 text-[20px]"
                        style={{ color: isSelected ? activeTheme.color : "#CBD5E1" }}
                      >
                        {isSelected ? "check_circle" : "radio_button_unchecked"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(selectedOptionId || atCapacity) && (
              <div className="border-t border-slate-100 bg-white/80 px-5 py-3.5">
                <button
                  id="skill-enroll-submit"
                  type="button"
                  disabled={!selectedOptionId || atCapacity || enrollMutation.isPending}
                  onClick={() => {
                    if (!selectedOptionId) return;
                    enrollMutation.mutate({
                      category_id: activeSkillCat.id,
                      option_id: selectedOptionId,
                    });
                  }}
                  className="w-full rounded-2xl px-4 py-3 text-[13px] font-black text-white shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                  style={
                    selectedOptionId && !atCapacity
                      ? { background: activeTheme.color, boxShadow: `0 6px 18px -4px ${activeTheme.glow}` }
                      : undefined
                  }
                >
                  {atCapacity
                    ? `Max ${maxActiveSkills} Skills Reached`
                    : enrollMutation.isPending
                      ? "Asking..."
                      : requiresParentPermission
                        ? "Ask Parents' Permission"
                        : "Start Training"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />

        <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-5 py-5 space-y-5">

          {/* ── Page Header ── */}
          <PhaseHeader
            title="Self"
            icon="favorite"
            accentColor={isFemale ? "#FF007F" : "#1D4ED8"}
          />

          {/* ── Hero Identity Card ── */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
            style={{ background: heroBg, boxShadow: heroGlow }}
          >
            {/* Decorative blobs — depth, not drama */}
            <div
              className="pointer-events-none absolute -top-8 -right-8 h-36 w-36 rounded-full opacity-60"
              style={{ background: blob1 }}
            />
            <div
              className="pointer-events-none absolute -bottom-6 -left-6 h-24 w-24 rounded-full opacity-50"
              style={{ background: blob2 }}
            />

            {/* ── Identity header ── */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 pt-1">
                <span
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-black text-white"
                  style={frosted}
                >
                  <span className="material-symbols-outlined text-[12px]">{getStageMeta(character.stage).icon}</span>
                  {character.stage}
                </span>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <h2
                    className="text-[24px] font-black leading-tight tracking-tight text-white"
                    style={{ textShadow: "0 2px 10px rgba(0,0,0,0.2)" }}
                  >
                    {character.first_name} {character.last_name}
                  </h2>
                  {(character.capabilities?.can_rename ?? (Number(character.age ?? 0) >= 18 && character.stage !== "Prison")) && (
                    <button
                      type="button"
                      onClick={() => { setNewFirst(character.first_name); setNewLast(character.last_name); setShowRename(true); }}
                      className="rounded-lg px-2 py-0.5 text-[10px] font-black text-white/90 active:scale-95"
                      style={frosted}
                    >
                      Rename
                    </button>
                  )}
                </div>
                {showRename && (
                  <div className="mt-3 flex flex-wrap gap-2 rounded-2xl bg-white/95 p-3 shadow-lg">
                    <input
                      value={newFirst}
                      onChange={(e) => setNewFirst(e.target.value)}
                      placeholder="First name"
                      className="w-28 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                    />
                    <input
                      value={newLast}
                      onChange={(e) => setNewLast(e.target.value)}
                      placeholder="Last name"
                      className="w-28 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                    />
                    <button
                      type="button"
                      disabled={renameMutation.isPending}
                      onClick={() => renameMutation.mutate({ first_name: newFirst, last_name: newLast })}
                      className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-black text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRename(false)}
                      className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-black text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {location && (
                  <div
                    className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-xl px-3 py-1"
                    style={frosted}
                  >
                    <span className="material-symbols-outlined text-[13px] text-white/70">location_on</span>
                    <span className="truncate text-[12px] font-semibold text-white/80">{location}</span>
                  </div>
                )}
              </div>

              {/* Avatar portrait */}
              <div
                className="relative flex h-32 w-24 shrink-0 overflow-hidden items-center justify-center rounded-2xl sm:h-36 sm:w-28"
                style={frosted}
              >
                {character.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img 
                    src={resolveAvatarUrl(character.avatar_url)} 
                    alt="Avatar" 
                    className="absolute h-full w-full object-cover scale-[1] translate-y-[0.2rem]" 
                  />
                ) : (
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: "3rem", color: "rgba(255,255,255,0.45)" }}
                  >
                    account_circle
                  </span>
                )}
              </div>
            </div>

            {/* ── Identity chips ── */}
            <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <span
                className="rounded-xl px-3 py-1.5 text-center text-[11px] font-black text-white"
                style={frosted}
              >
                Age {character.age}
              </span>
              <span
                className="rounded-xl px-3 py-1.5 text-center text-[11px] font-black text-white"
                style={frosted}
              >
                {genderEmoji} {character.gender}
              </span>

              {showMarital && (
                <span
                  className="col-span-2 flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black text-white sm:col-span-1"
                  style={frosted}
                >
                  <span className="material-symbols-outlined text-[12px]">{maritalIcon(character.marital_status)}</span>
                  {character.marital_status}
                </span>
              )}
            </div>


          </div>

          {/* ── Mind, Body & Health ── */}
          <Link
            href="/avatar"
            id="self-avatar-hub"
            className="group flex items-center gap-4 rounded-3xl px-4 py-3.5 transition-all duration-200 active:scale-[0.98]"
            style={{
              background: "linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)",
              border: "1.5px solid rgba(109,40,217,0.20)",
              boxShadow: "0 4px 20px -4px rgba(109,40,217,0.14), inset 0 1px 0 rgba(255,255,255,0.85)",
            }}
          >
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-105"
              style={{ background: "rgba(109,40,217,0.12)", border: "1.5px solid rgba(109,40,217,0.22)" }}
            >
              🎨
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-black tracking-tight text-slate-800">Customize Avatar</p>
              <p className="mt-0.5 truncate text-[11px] font-semibold text-violet-700/80">
                Change hair, outfit, glasses &amp; style
              </p>
            </div>
            <span className="material-symbols-outlined shrink-0 text-[20px] text-violet-500 transition-transform group-hover:translate-x-0.5">
              chevron_right
            </span>
          </Link>

          {character.stage !== "Prison" && (
            <Link
              href="/lifestyle/health"
              id="self-health-hub"
              className="group flex items-center gap-4 rounded-3xl px-4 py-3.5 transition-all duration-200 active:scale-[0.98]"
              style={{
                background: "linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 100%)",
                border: "1.5px solid rgba(2,132,199,0.22)",
                boxShadow: "0 4px 20px -4px rgba(2,132,199,0.16), inset 0 1px 0 rgba(255,255,255,0.85)",
              }}
            >
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-105"
                style={{ background: "rgba(2,132,199,0.14)", border: "1.5px solid rgba(2,132,199,0.25)" }}
              >
                🩺
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black tracking-tight text-slate-800">Mind, Body &amp; Health</p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-sky-700/80">
                  Doctor, gym, diet, spa, surgery &amp; wellness
                </p>
              </div>
              <span className="material-symbols-outlined shrink-0 text-[20px] text-sky-500 transition-transform group-hover:translate-x-0.5">
                chevron_right
              </span>
            </Link>
          )}

          {/* ── Social Profile & Creator Studio ── */}
          {character.stage !== "Prison" && Number(character.age ?? 0) >= 13 && (() => {
            const tags: string[] = Array.isArray(character.tags) ? character.tags : [];
            const followers = Number(character.game_state?.counters?.followers ?? 0);
            const isVerified = tags.includes("Verified_Creator");
            const isInfluencer = tags.includes("Influencer");
            const isCreatorActive = tags.includes("Creator_Active") || isInfluencer || isVerified;
            const tierLabel = isVerified
              ? "Verified ✓"
              : isInfluencer
                ? "Influencer 🔥"
                : isCreatorActive
                  ? "Creator"
                  : "Launch Profile";
            const fmtFollowers =
              followers >= 1_000_000
                ? `${(followers / 1_000_000).toFixed(1)}M followers`
                : followers >= 1_000
                  ? `${(followers / 1_000).toFixed(1)}K followers`
                  : `${followers.toLocaleString("en-IN")} followers`;
            return (
              <Link
                href="/lifestyle/creator"
                id="self-creator-hub"
                className="group flex items-center gap-4 rounded-3xl px-4 py-3.5 transition-all duration-200 active:scale-[0.98]"
                style={{
                  background: "linear-gradient(135deg, #FDF2F8 0%, #FCE7F3 100%)",
                  border: "1.5px solid rgba(219,39,119,0.22)",
                  boxShadow: "0 4px 20px -4px rgba(219,39,119,0.16), inset 0 1px 0 rgba(255,255,255,0.85)",
                }}
              >
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl transition-transform duration-200 group-hover:scale-105"
                  style={{ background: "rgba(219,39,119,0.14)", border: "1.5px solid rgba(219,39,119,0.25)" }}
                >
                  📱
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15px] font-black tracking-tight text-slate-800">Social Profile</p>
                    <span
                      className="shrink-0 rounded-lg px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-pink-700"
                      style={{ background: "rgba(219,39,119,0.12)", border: "1px solid rgba(219,39,119,0.22)" }}
                    >
                      {tierLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-pink-700/80">
                    {isCreatorActive ? fmtFollowers : "Start posting reels, podcasts & collabs"}
                  </p>
                </div>
                <span className="material-symbols-outlined shrink-0 text-[20px] text-pink-500 transition-transform group-hover:translate-x-0.5">
                  chevron_right
                </span>
              </Link>
            );
          })()}

          {/* ── Skills ── */}
          <section className="space-y-3 pb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">Skills</h2>
                <p className="text-[11px] font-semibold text-slate-400">
                  {isSkillsLoading
                    ? "Loading skills..."
                    : isSkillsUnlocked
                      ? "Tap a discipline to pick what you want to train"
                      : skillsCatalog
                        ? `Unlocks at Age ${skillsCatalog.min_age}`
                        : ""}
                </p>
              </div>
              {isSkillsUnlocked && (
                <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-600">
                  {activeSkills.length}/{maxActiveSkills}
                </span>
              )}
            </div>

            {/* ── Active Skills (listed at the top of Skills section) ── */}
            {activeSkills.length > 0 && (
              <div className="flex flex-col gap-3">
                {activeSkills.map((skill) => {
                  const t = THEME_MAP[skill.theme] ?? DEFAULT_THEME;
                  const pct = Math.min(100, Math.round((skill.level / Math.max(1, skill.max_level)) * 100));
                  return (
                    <div
                      key={`${skill.category_id}-${skill.option_id}`}
                      id={`active-skill-${skill.option_id}`}
                      className="rounded-3xl p-4"
                      style={{
                        background: t.bg,
                        boxShadow: `0 4px 20px -4px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.8)`,
                        border: `1.5px solid ${t.color}28`,
                      }}
                    >
                      <div className="flex items-center gap-3.5">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl"
                          style={{ background: `${t.color}18`, border: `1.5px solid ${t.color}30` }}
                        >
                          {skill.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[15px] font-black tracking-tight text-slate-800">{skill.label}</p>
                            <span className="shrink-0 text-[11px] font-black" style={{ color: t.color }}>
                              Lv {skill.level}/{skill.max_level}
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-slate-500">{skill.category_label}</p>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/75">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, background: t.color }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex justify-end gap-2">
                        {confirmDropId === skill.option_id ? (
                          <>
                            <button
                              type="button"
                              disabled={isSkillMutating}
                              onClick={() => setConfirmDropId(null)}
                              className="rounded-2xl border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-black text-slate-600 transition hover:bg-white active:scale-95 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              id={`skill-drop-confirm-${skill.option_id}`}
                              disabled={isSkillMutating}
                              onClick={() => {
                                setConfirmDropId(null);
                                dropMutation.mutate({ category_id: skill.category_id, option_id: skill.option_id });
                              }}
                              className="rounded-2xl bg-rose-500 px-3.5 py-2 text-xs font-black text-white transition active:scale-95 disabled:opacity-50"
                            >
                              Confirm Drop
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            id={`skill-drop-${skill.option_id}`}
                            disabled={isSkillMutating}
                            onClick={() => setConfirmDropId(skill.option_id)}
                            className="rounded-2xl border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-black text-slate-600 transition hover:bg-white active:scale-95 disabled:opacity-50"
                          >
                            Drop
                          </button>
                        )}
                        <button
                          type="button"
                          id={`skill-effort-${skill.option_id}`}
                          disabled={isSkillMutating}
                          onClick={() =>
                            effortMutation.mutate({ category_id: skill.category_id, option_id: skill.option_id })
                          }
                          className="rounded-2xl px-4 py-2 text-xs font-black text-white shadow-xs transition active:scale-95 disabled:opacity-50"
                          style={{ background: t.color }}
                        >
                          Effort ⚡
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!isSkillsLoading && skillCategories.length > 0 && (
              <div className="flex flex-col gap-3">
                {skillCategories.map((cat) => {
                  const t = THEME_MAP[cat.theme] ?? DEFAULT_THEME;

                  if (!cat.unlocked) {
                    return (
                      <button
                        key={cat.id}
                        id={`self-skill-${cat.id}`}
                        type="button"
                        disabled
                        className="flex w-full cursor-not-allowed items-center gap-4 overflow-hidden rounded-3xl border border-slate-200/70 bg-slate-100/80 px-4 py-4 opacity-60 grayscale-[35%]"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-200/70 text-2xl">
                          {cat.emoji}
                        </div>
                        <div className="min-w-0 flex-1 text-left">
                          <p className="text-[15px] font-black tracking-tight text-slate-700">{cat.label}</p>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{cat.description}</p>
                        </div>
                        {cat.lock_reason && (
                          <span className="shrink-0 rounded-lg bg-slate-200/90 px-2.5 py-1 text-[10px] font-black text-slate-600">
                            🔒 {cat.lock_reason}
                          </span>
                        )}
                      </button>
                    );
                  }

                return (
                  <button
                    key={cat.id}
                    id={`self-skill-${cat.id}`}
                    type="button"
                    onClick={() => openSkillModal(cat)}
                    className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl px-4 py-4 transition-all duration-200 active:scale-[0.98]"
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
                      {cat.emoji}
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <p className="text-[15px] font-black tracking-tight text-slate-800">{cat.label}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{cat.description}</p>
                    </div>
                    <span
                      className="material-symbols-outlined shrink-0 text-[20px] transition-transform duration-200 group-hover:translate-x-0.5"
                      style={{ color: `${t.color}99` }}
                    >
                      chevron_right
                    </span>
                  </button>
                );
              })}
              </div>
            )}
          </section>

        </main>
      </div>
    </>
  );
}
