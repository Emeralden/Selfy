"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function ZooPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "zoo",
    queryKey: "v3-zoo",
    defaultIcon: "pets",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Wildlife Sanctuary." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="zoo" data={data} title="Wildlife Sanctuary" icon="pets" backHref="/office/empires" accentColor="#059669" />

        {!data.open ? (
          <section className="rounded-[24px] border border-emerald-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🦁</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Open Your Own Zoo & Sanctuary</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Collect rare Indian species, breed cubs, hire vets, and earn automatic yearly ticket revenue!
            </p>
            <button
              type="button"
              onClick={() => act.mutate({ action: "open_sanctuary" })}
              disabled={act.isPending}
              className="mt-4 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-50"
            >
              Open Sanctuary — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Est. Profit/Yr</div>
                <div className="mt-1 text-sm font-black text-slate-800">{formatINR(data.est_yearly_profit)}</div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-sky-700">Ticket</div>
                <div className="mt-1 text-sm font-black text-slate-800">{formatINR(data.ticket_price)}</div>
              </div>
              <div className="rounded-2xl border border-purple-100 bg-purple-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">Vets</div>
                <div className="mt-1 text-sm font-black text-slate-800">{data.vets}</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "hire_vet" })} className="rounded-xl bg-white px-4 py-2 text-xs font-black text-slate-700 border border-slate-200 shadow-xs disabled:opacity-50">
                + Hire Vet ({formatINR(data.vet_hire_cost)})
              </button>
              {[250, 400, 750, 1200].map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ action: "set_ticket_price", payload: { price: p } })}
                  className={`rounded-xl px-3 py-2 text-xs font-black border disabled:opacity-50 ${data.ticket_price === p ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-600 border-slate-200"}`}
                >
                  ₹{p}
                </button>
              ))}
            </section>

            {data.animals.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Your Exhibits ({data.animals.length})</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.animals.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{a.emoji}</span>
                        <div>
                          <div className="text-sm font-black text-slate-800">{a.name}</div>
                          <div className="text-[11px] font-bold text-slate-400">{a.rarity} · Age {a.age}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={act.isPending}
                        onClick={() => act.mutate({ action: "breed_animal", payload: { animal_id: a.id } })}
                        className="rounded-xl bg-pink-50 px-3 py-1.5 text-[11px] font-black text-pink-700 border border-pink-200 disabled:opacity-50"
                      >
                        Breed
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Adopt Rare Species</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.species_catalog.map((s: any) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ action: "buy_animal", payload: { species_id: s.id } })}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{s.emoji}</span>
                      <div>
                        <div className="text-sm font-black text-slate-800">{s.name}</div>
                        <div className="text-[11px] font-bold text-emerald-600">{s.rarity} · +{s.ticket_boost} visitors</div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-slate-700">{formatINR(s.cost)}</span>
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
