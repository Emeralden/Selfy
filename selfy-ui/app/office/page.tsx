"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "../components/Header";
import ChoicePicker from "../components/ChoicePicker";
import { useCharacterStore } from "../store/useCharacterStore";
import { usePopupStore } from "../store/usePopupStore";
import { useActionHandler, type PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";
import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";

type JobListing = {
  id: string;
  title: string;
  company: string;
  emoji: string;
  theme: string;
  salary: number;
  description: string;
  eligible: boolean;
  lock_reason: string | null;
};

type OfficeStatus = {
  employed: boolean;
  job_title: string | null;
  salary: number;
  has_degree: boolean;
  jobs: JobListing[];
};

type TxResult = {
  title: string;
  body: string;
  icon?: string;
};

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export default function OfficePage() {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);

  const { data: character, isLoading } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  const { data: status } = useQuery<OfficeStatus>({
    queryKey: ["office-status", charId, character?.age, character?.job_title, character?.salary],
    queryFn: async () => (await apiClient.get(`/office/${charId}/status`)).data,
    enabled: !!charId && character?.age != null,
  });

  const { data: officeActions = [], isLoading: isActionsLoading } = useQuery<PhaseAction[]>({
    queryKey: ["office-actions", charId, character?.age],
    queryFn: async () => (await apiClient.get(`/office/${charId}/actions`)).data,
    enabled: !!charId && character?.age != null && !!status?.employed,
  });

  const { handleAction, pickOutcome, dismissChoice, pendingChoice, isPending } =
    useActionHandler({
      phase:           "office",
      charId,
      popupIcon:       "work",
      extraInvalidate: [
        ["office-status", charId],
        ["office-actions", charId],
        ["events", charId],
      ],
    });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["character", charId] });
    queryClient.invalidateQueries({ queryKey: ["office-status", charId] });
    queryClient.invalidateQueries({ queryKey: ["office-actions", charId] });
    queryClient.invalidateQueries({ queryKey: ["events", charId] });
  };

  const applyMutation = useMutation<TxResult, Error, string>({
    mutationFn: async (jobId) => (await apiClient.post(`/office/${charId}/apply`, { job_id: jobId })).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "work");
      invalidateAll();
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Could not apply.", "Oops!", "error");
    },
  });

  const resignMutation = useMutation<TxResult, Error, void>({
    mutationFn: async () => (await apiClient.post(`/office/${charId}/resign`)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon ?? "door_open");
      invalidateAll();
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Could not resign.", "Oops!", "error");
    },
  });

  if (isLoading || !character) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <h1 className="animate-pulse text-xl font-black text-primary">Loading...</h1>
      </div>
    );
  }

  const employed = status?.employed ?? !!character.job_title;
  const currentTitle = status?.job_title ?? character.job_title ?? "Unemployed";
  const currentSalary = status?.salary ?? character.salary ?? 0;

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
          {/* ── Header ── */}
          <header className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/70 px-5 py-3 shadow-sm backdrop-blur-xl">
            <div className="absolute inset-0 bg-linear-to-br from-white/40 via-transparent to-slate-100/40" />
            <div className="relative flex items-center justify-center">
              <Link href="/" className="absolute left-0">
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-600/15 bg-indigo-600/10 shadow-inner transition-all duration-150 hover:opacity-80 active:scale-95"
                >
                  <span className="material-symbols-outlined text-on-surface-variant">arrow_back</span>
                </button>
              </Link>

              <h1 className="text-2xl font-black tracking-tight text-slate-800/95">Office</h1>

              <div className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-2xl border border-indigo-600/15 bg-indigo-600/10 shadow-inner">
                <span className="material-symbols-outlined text-lg text-indigo-600">work</span>
              </div>
            </div>
          </header>

          {/* ── Hero Career Card ── */}
          <div
            className="relative overflow-hidden rounded-3xl p-5"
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

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <span
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-black text-white"
                  style={{ background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.25)" }}
                >
                  <span className="material-symbols-outlined text-[12px]">
                    {employed ? "badge" : "work_outline"}
                  </span>
                  {employed ? "Active Role" : "Job Hunting"}
                </span>

                <h2 className="mt-2 truncate text-[22px] font-black leading-tight tracking-tight text-white">
                  {currentTitle}
                </h2>
                <p className="mt-1 text-[13px] font-bold text-white/80">
                  {employed ? `${formatINR(currentSalary)} / yr` : "No active salary yet"}
                </p>
              </div>

              {employed && (
                <button
                  type="button"
                  disabled={resignMutation.isPending}
                  onClick={() => resignMutation.mutate()}
                  className="shrink-0 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-black text-white backdrop-blur transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
                  style={{ border: "1px solid rgba(255,255,255,0.25)" }}
                >
                  Resign
                </button>
              )}
            </div>
          </div>

          {/* ── Office Actions (when employed) ── */}
          {employed && !isActionsLoading && officeActions.length > 0 && (
            <section className="space-y-3">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">Workday</h2>
                <p className="text-[11px] font-semibold text-slate-400">Grind, pitch raises, and survive office politics</p>
              </div>

              <div className="flex flex-col gap-3">
                {officeActions.map((action) => {
                  const t = THEME_MAP[action.theme] ?? DEFAULT_THEME;
                  return (
                    <button
                      key={action.id}
                      id={`office-action-${action.id}`}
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
                      <div className="flex-1 text-left">
                        <p className="text-[15px] font-black tracking-tight text-slate-800">{action.label}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{action.description}</p>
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
            </section>
          )}

          {/* ── Job Market ── */}
          <section className="space-y-3 pb-6">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">Job Market</h2>
              <p className="text-[11px] font-semibold text-slate-400">Apply anywhere — your college & grades decide if you get in</p>
            </div>

            <div className="flex flex-col gap-3">
              {(status?.jobs ?? []).map((job) => {
                const t = THEME_MAP[job.theme] ?? DEFAULT_THEME;
                return (
                  <div
                    key={job.id}
                    id={`office-job-${job.id}`}
                    className={`rounded-3xl border p-4 shadow-xs transition-all ${
                      job.eligible
                        ? "border-slate-100 bg-white/90"
                        : "border-slate-200/70 bg-slate-100/80 opacity-65 grayscale-[30%]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl"
                        style={{ background: `${t.color}14`, border: `1.5px solid ${t.color}25` }}
                      >
                        {job.emoji}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[15px] font-black tracking-tight text-slate-800">{job.title}</p>
                          <span className="text-[12px] font-black text-emerald-700">
                            {formatINR(job.salary)}/yr
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-slate-500">{job.company}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{job.description}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      {job.lock_reason && (
                        <span className="rounded-lg bg-slate-200/90 px-2.5 py-1 text-[10px] font-black text-slate-600">
                          🔒 {job.lock_reason}
                        </span>
                      )}
                      {job.eligible && (
                        <button
                          type="button"
                          id={`office-apply-${job.id}`}
                          disabled={applyMutation.isPending}
                          onClick={() => applyMutation.mutate(job.id)}
                          className="rounded-2xl px-4 py-2 text-xs font-black text-white transition active:scale-95 disabled:opacity-50"
                          style={{ background: t.color }}
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
