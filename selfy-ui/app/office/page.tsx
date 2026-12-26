"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import PhaseHeader from "../components/PhaseHeader";
import LoadingScreen from "../components/LoadingScreen";
import ErrorState from "../components/ErrorState";
import { useCharacterStore } from "../store/useCharacterStore";
import { apiClient } from "@/lib/apiClient";
import { formatINR } from "@/lib/format";
import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";
import type { OfficeStatus } from "./careerCategories";

const BENTO_TILES = {
  jobs: { color: "#4F46E5", bg: "linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 100%)", glow: "rgba(79,70,229,0.18)" },
  empires: { color: "#9333EA", bg: "linear-gradient(135deg, #FAF5FF 0%, #F3E8FF 100%)", glow: "rgba(147,51,234,0.18)" },
  military: { color: "#059669", bg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)", glow: "rgba(5,150,105,0.18)" },
  hustles: { color: "#EA580C", bg: "linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)", glow: "rgba(234,88,12,0.18)" },
};

export default function OfficePage() {
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: status } = useQuery<OfficeStatus>({
    queryKey: ["office-status", charId, character?.age, character?.job_title, character?.salary],
    queryFn: async () => (await apiClient.get(`/office/${charId}/status`)).data,
    enabled: !!charId && character?.age != null,
  });

  const allJobs = status?.jobs ?? [];
  const eligibleJobs = useMemo(
    () => allJobs.filter((j) => j.eligible).sort((a, b) => b.salary - a.salary),
    [allJobs]
  );
  const topMatches = eligibleJobs.slice(0, 3);

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load your career status." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const age = Number(character.age ?? 0);
  const inPrison = character.stage === "Prison";
  const retired = status?.retired ?? (age >= 61 || character.job_title === "Retired");
  const employed = status?.employed ?? (!!character.job_title && !retired);
  const currentTitle = status?.job_title ?? character.job_title ?? "Unemployed";
  const currentSalary = status?.salary ?? character.salary ?? 0;
  const empireCount = age >= 18 && !inPrison ? 8 : 3;

  const tiles = [
    {
      href: "/office/jobs",
      emoji: "💼",
      title: "Job Market",
      subtitle: `${eligibleJobs.length} eligible · ${allJobs.length} total`,
      subtitleClass: "text-indigo-600/80",
      theme: BENTO_TILES.jobs,
    },
    {
      href: "/office/empires",
      emoji: "🌟",
      title: "Special Empires",
      subtitle: `${empireCount} empires & labs`,
      subtitleClass: "text-purple-600/80",
      theme: BENTO_TILES.empires,
    },
    {
      href: "/office/jobs?filter=military",
      emoji: "🪖",
      title: "Armed Forces",
      subtitle: "4 military branches",
      subtitleClass: "text-emerald-700/80",
      theme: BENTO_TILES.military,
    },
    {
      href: "/office/hustles",
      emoji: "⚡",
      title: "Hustles & Ed",
      subtitle: "Gigs · Politics · Ed",
      subtitleClass: "text-orange-600/80",
      theme: BENTO_TILES.hustles,
    },
  ];

  const heroInner = (
    <div
      className="relative overflow-hidden rounded-3xl p-5 transition active:scale-[0.99]"
      style={{
        background: employed
          ? "linear-gradient(135deg, #1E1B4B 0%, #3730A3 50%, #4F46E5 100%)"
          : "linear-gradient(135deg, #334155 0%, #475569 50%, #64748B 100%)",
        boxShadow: employed
          ? "0 8px 32px -8px rgba(79,70,229,0.45)"
          : "0 8px 32px -8px rgba(51,65,85,0.35)",
      }}
    >
      <div
        className="pointer-events-none absolute -top-8 -right-8 h-36 w-36 rounded-full opacity-50"
        style={{ background: "radial-gradient(circle, rgba(199,210,254,0.35), transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-8 -left-6 h-28 w-28 rounded-full opacity-40"
        style={{ background: "radial-gradient(circle, rgba(167,139,250,0.4), transparent 70%)" }}
      />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <span
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white"
            style={{ background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.25)" }}
          >
            <span className="material-symbols-outlined text-[12px]">
              {retired ? "elderly" : employed ? "badge" : "work_outline"}
            </span>
            {retired ? "Retired" : employed ? "Active Role" : "Job Hunting"}
          </span>

          <h2 className="mt-2 truncate text-[22px] font-black leading-tight tracking-tight text-white">
            {currentTitle}
          </h2>
          <p className="mt-1 text-[13px] font-bold text-white/80">
            {currentSalary > 0
              ? `${formatINR(currentSalary)} / yr${retired ? " pension" : ""}`
              : "No active salary yet"}
          </p>
        </div>

        {(employed || !retired) && (
          <span
            className="inline-flex shrink-0 items-center gap-0.5 rounded-2xl bg-white/15 px-3 py-1.5 text-xs font-black text-white backdrop-blur"
            style={{ border: "1px solid rgba(255,255,255,0.25)" }}
          >
            {employed ? "Manage" : "Browse"}
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />

      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
        <PhaseHeader title="Career Hub" icon="work" accentColor="#4F46E5" />

        {/* ── Clean Hero Career Card ── */}
        {employed ? (
          <Link href="/office/job" className="block">
            {heroInner}
          </Link>
        ) : !retired ? (
          <Link href="/office/jobs" className="block">
            {heroInner}
          </Link>
        ) : (
          heroInner
        )}

        {/* ── Uniform 2×2 Nuance Pastel Bento Grid ── */}
        <section className="space-y-2.5">
          <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Explore Paths</h2>
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((tile) => (
              <Link
                key={tile.href}
                href={tile.href}
                className="group flex h-[128px] flex-col justify-between rounded-3xl p-4 text-left transition-all active:scale-[0.97]"
                style={{
                  background: tile.theme.bg,
                  border: `1.5px solid ${tile.theme.color}22`,
                  boxShadow: `0 4px 20px -4px ${tile.theme.glow}, inset 0 1px 0 rgba(255,255,255,0.8)`,
                }}
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-2xl text-xl transition-transform duration-200 group-hover:scale-105"
                  style={{
                    background: `${tile.theme.color}18`,
                    border: `1.5px solid ${tile.theme.color}28`,
                  }}
                >
                  {tile.emoji}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-black tracking-tight text-slate-800">{tile.title}</p>
                  <p className={`truncate text-[10px] font-bold uppercase tracking-wider ${tile.subtitleClass}`}>
                    {tile.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── Top Matches Strip (when unemployed) ── */}
        {!employed && topMatches.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400">🎯 Top Matches For You</h2>
            <div className="flex flex-col gap-2.5">
              {topMatches.map((job) => {
                const t = THEME_MAP[job.theme] ?? DEFAULT_THEME;
                return (
                  <Link
                    key={job.id}
                    href={`/office/jobs?job=${job.id}`}
                    className="flex items-center justify-between rounded-3xl p-3.5 text-left transition active:scale-[0.98]"
                    style={{
                      background: "linear-gradient(135deg, #FFFFFF 0%, #F8FAFF 100%)",
                      border: `1.5px solid ${t.color}22`,
                      boxShadow: `0 4px 20px -4px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.8)`,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
                        style={{ background: `${t.color}14` }}
                      >
                        {job.emoji}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-black tracking-tight text-slate-800">{job.title}</p>
                        <p className="text-[11px] font-bold text-emerald-600">{formatINR(job.salary)}/yr</p>
                      </div>
                    </div>
                    <span
                      className="shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-black text-white"
                      style={{ background: t.color }}
                    >
                      Interview
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
