"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function CartelPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "cartel",
    queryKey: "v4-cartel",
    defaultIcon: "science",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Cartel & Lab." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="cartel" data={data} title="Cartel & Lab" icon="science" backHref="/lifestyle/crime" accentColor="#991B1B" />

        {!data.open ? (
          <section className="rounded-[24px] border border-red-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🧪</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Open Your Underground Lab</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">Mix custom batches, expand street turf, hunt undercover rats, or flip as an informant for Witness Protection.</p>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "open_cartel" })} className="mt-4 rounded-2xl bg-red-700 px-6 py-3 text-sm font-black text-white disabled:opacity-50">
              Open Lab — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl border border-red-100 bg-red-50 p-3">
                <div className="text-[10px] font-black uppercase text-red-700">Turf</div>
                <div className="text-base font-black text-slate-800">{data.turf}/10</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-black uppercase text-slate-600">Crew</div>
                <div className="text-base font-black text-slate-800">{data.crew.length}</div>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-3">
                <div className="text-[10px] font-black uppercase text-amber-700">Sting</div>
                <div className="text-base font-black text-slate-800">{data.evidence}%</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "mix_batch", payload: { base: "Synthetic", purity: 88, name: "Blue Pulse" } })} className="rounded-xl bg-red-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50">🧪 Mix Batch (₹80K)</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "recruit_crew" })} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 disabled:opacity-50">+ Recruit Crew (₹1L)</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "hunt_rat" })} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-black text-red-700 disabled:opacity-50">Hunt Rats</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "expand_turf" })} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-black text-amber-700 disabled:opacity-50">+ Turf (₹2L)</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "gather_sting_evidence" })} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-black text-sky-700 disabled:opacity-50">Gather Sting Intel</button>
            </section>

            {data.batches.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase text-slate-500">Inventory Batches</h3>
                {data.batches.map((b: any) => (
                  <div key={b.id} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                    <div>
                      <div className="text-sm font-black text-slate-800">{b.name} ({b.purity}% Pure)</div>
                      <div className="text-[11px] font-bold text-slate-400">{b.base} · Est. {formatINR(b.street_value)}</div>
                    </div>
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "sell_batch", payload: { batch_id: b.id } })} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-black text-white disabled:opacity-50">Sell</button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
