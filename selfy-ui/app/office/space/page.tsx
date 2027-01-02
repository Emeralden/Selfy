"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function SpacePage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "space",
    queryKey: "v4-space",
    defaultIcon: "rocket_launch",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Space Academy." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="space" data={data} title="Space Academy" icon="rocket_launch" backHref="/office/empires" accentColor="#4F46E5" />

        {!data.enrolled ? (
          <section className="rounded-[24px] border border-indigo-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🚀</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Enroll at ISRO Space Academy</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">Train Flight/Tech/Fitness, launch deep-space probes, decrypt alien signals, and win the Nobel Prize.</p>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "enroll_academy" })} className="mt-4 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50">
              Enroll — {formatINR(data.enroll_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
                <div className="text-[10px] font-black uppercase text-emerald-700">Fitness</div>
                <div className="text-base font-black text-slate-800">{data.fitness}</div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50 p-3">
                <div className="text-[10px] font-black uppercase text-sky-700">Flight</div>
                <div className="text-base font-black text-slate-800">{data.flight}</div>
              </div>
              <div className="rounded-2xl border border-purple-100 bg-purple-50 p-3">
                <div className="text-[10px] font-black uppercase text-purple-700">Tech</div>
                <div className="text-base font-black text-slate-800">{data.tech}</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              {["fitness", "flight", "tech"].map((t) => (
                <button key={t} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "train_skill", payload: { track: t } })} className="rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-black capitalize text-indigo-700 disabled:opacity-50">
                  Train {t}
                </button>
              ))}
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "launch_probe" })} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">🪐 Launch Probe</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "scan_alien_signal" })} className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-black text-emerald-700 disabled:opacity-50">👽 Scan Signal</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "publish_paper" })} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-black text-amber-700 disabled:opacity-50">📄 Publish Paper ({data.papers})</button>
            </section>

            {data.probes.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase text-slate-500">Discovered Bodies ({data.probes.length})</h3>
                <div className="grid grid-cols-2 gap-2">
                  {data.probes.map((p: any) => (
                    <div key={p.id} className="rounded-2xl border border-slate-100 bg-white p-3 text-sm font-black text-slate-800 shadow-xs">
                      🪐 {p.name} <span className="block text-[11px] font-bold text-indigo-500">{p.kind}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
