"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function CultPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "cult",
    queryKey: "v4-cult",
    defaultIcon: "auto_awesome",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Wellness Commune." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="cult" data={data} title="Wellness Commune" icon="auto_awesome" backHref="/office/empires" accentColor="#7C3AED" />

        {!data.open ? (
          <section className="rounded-[24px] border border-purple-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🕯️</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Found Your Wellness Commune</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">Recruit followers, promote adepts, host ceremonies, build compound structures, and collect annual offerings.</p>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "open_cult" })} className="mt-4 rounded-2xl bg-purple-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50">
              Establish Commune — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl border border-purple-100 bg-purple-50 p-3">
                <div className="text-[10px] font-black uppercase text-purple-700">Followers</div>
                <div className="text-base font-black text-slate-800">{data.devotees.length}</div>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-3">
                <div className="text-[10px] font-black uppercase text-amber-700">Structures</div>
                <div className="text-base font-black text-slate-800">{data.structures.length}</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "recruit_devotee" })} className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">+ Recruit Follower</button>
              {data.ceremonies.map((c: any) => (
                <button key={c.id} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "hold_ceremony", payload: { ceremony_id: c.id } })} className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-black text-purple-700 disabled:opacity-50">
                  {c.emoji} {c.name}
                </button>
              ))}
            </section>

            {data.devotees.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase text-slate-500">Named Followers</h3>
                <div className="space-y-2">
                  {data.devotees.map((d: any) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                      <div>
                        <div className="text-sm font-black text-slate-800">{d.name} · <span className="text-purple-600">{d.rank}</span></div>
                        <div className="text-[11px] font-bold text-slate-400">Devotion {d.devotion}%</div>
                      </div>
                      <div className="flex gap-1.5">
                        {d.rank !== "Adept" && (
                          <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "promote_devotee", payload: { devotee_id: d.id } })} className="rounded-lg bg-purple-50 px-2.5 py-1 text-[11px] font-black text-purple-700 border border-purple-200 disabled:opacity-50">Promote</button>
                        )}
                        <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "demand_offering", payload: { devotee_id: d.id } })} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-700 border border-emerald-200 disabled:opacity-50">Offering</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase text-slate-500">Compound Structures</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.structure_catalog.map((s: any) => (
                  <button key={s.id} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "build_structure", payload: { structure_id: s.id } })} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs disabled:opacity-50">
                    <span className="text-sm font-black text-slate-800">{s.emoji} {s.name}</span>
                    <span className="text-xs font-black text-slate-600">{formatINR(s.cost)}</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
