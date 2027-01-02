"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { formatINR } from "@/lib/format";
import { THEME_MAP, DEFAULT_THEME } from "@/lib/themeMap";
import {
  CAREER_FILTERS,
  INTERVIEW_QUESTIONS,
  classifyJob,
  type CareerFilter,
  type InterviewQuestion,
  type JobListing,
  type OfficeStatus,
  type TxResult,
} from "../careerCategories";

const VALID_FILTERS = new Set<CareerFilter>(CAREER_FILTERS.map((f) => f.id));

export default function JobMarketPage() {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);

  const [filter, setFilter] = useState<CareerFilter>("eligible");
  const [search, setSearch] = useState("");
  const [selectedJob, setSelectedJob] = useState<JobListing | null>(null);
  const [modalStep, setModalStep] = useState<"detail" | "interview">("detail");
  const [activeQuestion, setActiveQuestion] = useState<InterviewQuestion | null>(null);
  const pendingJobParamRef = useRef<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const f = params.get("filter") as CareerFilter | null;
    if (f && VALID_FILTERS.has(f)) {
      setFilter(f);
    }
    const jobParam = params.get("job");
    if (jobParam) {
      pendingJobParamRef.current = jobParam;
    }
  }, []);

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

  useEffect(() => {
    const wanted = pendingJobParamRef.current;
    if (!wanted || !status?.jobs?.length) return;
    const match = status.jobs.find((j) => j.id === wanted);
    if (match && match.eligible) {
      setSelectedJob(match);
      setModalStep("detail");
      setActiveQuestion(null);
    }
    pendingJobParamRef.current = null;
  }, [status?.jobs]);

  const invalidateAll = () => {
    for (const key of ["character", "office-status", "office-actions", "events", "net-worth"]) {
      queryClient.invalidateQueries({ queryKey: [key, charId] });
    }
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

  const allJobs = status?.jobs ?? [];
  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allJobs
      .filter((job) => {
        if (filter === "eligible" && !job.eligible) return false;
        if (filter !== "eligible" && filter !== "all" && classifyJob(job) !== filter) return false;
        if (q && !`${job.title} ${job.company} ${job.description}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.salary - a.salary);
  }, [allJobs, filter, search]);

  const openJobDetail = (job: JobListing) => {
    setSelectedJob(job);
    setModalStep("detail");
    setActiveQuestion(null);
  };

  const startInterview = () => {
    const q = INTERVIEW_QUESTIONS[Math.floor(Math.random() * INTERVIEW_QUESTIONS.length)];
    setActiveQuestion(q);
    setModalStep("interview");
  };

  const submitInterviewAnswer = () => {
    if (!selectedJob) return;
    const jobId = selectedJob.id;
    setSelectedJob(null);
    setModalStep("detail");
    setActiveQuestion(null);
    applyMutation.mutate(jobId);
  };

  const closeJobModal = () => {
    if (applyMutation.isPending) return;
    setSelectedJob(null);
    setModalStep("detail");
    setActiveQuestion(null);
  };

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load the job market." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const selectedTheme = selectedJob ? (THEME_MAP[selectedJob.theme] ?? DEFAULT_THEME) : DEFAULT_THEME;

  return (
    <>
      {/* ── Frosted Job Detail & 4-Choice Interview Modal ── */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-5"
          style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
          onClick={closeJobModal}
        >
          <div className="vignette-overlay absolute inset-0 bg-slate-950/35" />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex w-full max-w-sm flex-col overflow-hidden rounded-4xl border border-white/60 bg-white/90 backdrop-blur-2xl shadow-[0_32px_80px_-12px_rgba(0,0,0,0.28),0_0_0_1px_rgba(255,255,255,0.5)_inset]"
          >
            <div className="h-1.5 w-full" style={{ background: selectedTheme.color }} />
            <button
              type="button"
              onClick={closeJobModal}
              aria-label="Close job modal"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100/90 text-slate-500 transition hover:bg-slate-200/80 active:scale-95"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            {modalStep === "detail" ? (
              <div className="px-6 pt-6 pb-6">
                <div className="mb-3 flex justify-center">
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-3xl text-3xl shadow-inner"
                    style={{ background: selectedTheme.bg, border: `1.5px solid ${selectedTheme.color}30` }}
                  >
                    {selectedJob.emoji}
                  </div>
                </div>
                <p className="text-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {selectedJob.company}
                </p>
                <h3 className="mt-1 text-center text-[22px] font-black leading-tight tracking-tight text-slate-800">
                  {selectedJob.title}
                </h3>
                <p className="mt-2 text-center text-sm font-black text-emerald-600">
                  {formatINR(selectedJob.salary)} / yr
                </p>
                <p className="mt-3 text-center text-[13px] font-semibold leading-relaxed text-slate-500">
                  {selectedJob.description}
                </p>
                <button
                  type="button"
                  id="job-modal-start-interview"
                  onClick={startInterview}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black text-white shadow-md transition active:scale-[0.97]"
                  style={{ background: `linear-gradient(135deg, ${selectedTheme.color} 0%, #6D28D9 100%)` }}
                >
                  <span className="material-symbols-outlined text-[18px]">mic</span>
                  Start Interview
                </button>
              </div>
            ) : (
              <div className="px-6 pt-6 pb-6">
                <p className="text-center text-[10px] font-black uppercase tracking-widest text-violet-600">
                  Live Interview · {selectedJob.company}
                </p>
                <h3 className="mt-2 text-center text-[18px] font-black leading-snug tracking-tight text-slate-800">
                  &ldquo;{activeQuestion?.question}&rdquo;
                </h3>
                <div className="mt-4 flex flex-col gap-2">
                  {activeQuestion?.answers.map((ans, idx) => (
                    <button
                      key={idx}
                      type="button"
                      id={`interview-answer-${idx}`}
                      disabled={applyMutation.isPending}
                      onClick={submitInterviewAnswer}
                      className="rounded-2xl border border-slate-200/90 bg-white/90 px-4 py-3 text-left text-[13px] font-bold text-slate-700 shadow-xs transition hover:border-violet-300 hover:bg-violet-50/70 active:scale-[0.98]"
                    >
                      {ans}
                    </button>
                  ))}
                  <button
                    type="button"
                    id="interview-surprise-me"
                    disabled={applyMutation.isPending}
                    onClick={submitInterviewAnswer}
                    className="mt-1 rounded-2xl bg-violet-600 px-4 py-2.5 text-xs font-black text-white shadow-sm transition active:scale-[0.97]"
                  >
                    🎲 Surprise Me
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />

        <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-8">
          <PhaseHeader title="Job Market" icon="work" backHref="/office" accentColor="#4F46E5" />

          <p className="px-1 text-[11px] font-semibold text-slate-400">
            {filteredJobs.length} role{filteredJobs.length === 1 ? "" : "s"} shown · tap Apply for a live interview
          </p>

          <div className="relative">
            <span className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[18px] text-slate-400">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${allJobs.length || 82} careers, companies...`}
              className="w-full rounded-2xl border border-slate-200/80 bg-white/90 py-2.5 pr-4 pl-10 text-[13px] font-semibold text-slate-800 shadow-xs outline-none transition focus:border-indigo-400"
            />
          </div>

          <div className="hide-scrollbar flex gap-2 overflow-x-auto pb-1">
            {CAREER_FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 rounded-xl border px-3 py-1.5 text-[11px] font-black transition active:scale-95 ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-200/80 bg-white/90 text-slate-600"
                  }`}
                >
                  {f.emoji} {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5">
            {filteredJobs.length === 0 ? (
              <div className="rounded-3xl border border-slate-100 bg-white/80 p-6 text-center text-xs font-bold text-slate-400">
                No matching roles found. Try switching to &ldquo;All&rdquo;!
              </div>
            ) : (
              filteredJobs.map((job) => {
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
                          onClick={() => openJobDetail(job)}
                          className="rounded-2xl px-4 py-2 text-xs font-black text-white transition active:scale-95 disabled:opacity-50"
                          style={{ background: t.color }}
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </main>
      </div>
    </>
  );
}
