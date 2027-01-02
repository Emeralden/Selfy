"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function MuseumPage() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "museum",
    queryKey: "v3-museum",
    defaultIcon: "museum",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Private Museum." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="museum" data={data} title="Private Museum" icon="account_balance" backHref="/office/empires" accentColor="#7C3AED" />

        {!data.open ? (
          <section className="rounded-[24px] border border-purple-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🏛️</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Open Your Private Museum</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Display rare antiques, heirlooms, and art — appraise pieces to spot fakes, polish exhibits, and earn ticket revenue!
            </p>
            <button
              type="button"
              onClick={() => act.mutate({ action: "open_museum" })}
              disabled={act.isPending}
              className="mt-4 rounded-2xl bg-purple-600 px-6 py-3 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-50"
            >
              Open Museum — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-purple-100 bg-purple-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">Est. Profit/Yr</div>
                <div className="mt-1 text-sm font-black text-slate-800">{formatINR(data.est_yearly_profit)}</div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-sky-700">Wings</div>
                <div className="mt-1 text-sm font-black text-slate-800">{data.wings}</div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Ticket</div>
                <div className="mt-1 text-sm font-black text-slate-800">{formatINR(data.ticket_price)}</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "expand_wing" })} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 shadow-xs disabled:opacity-50">
                + Expand Wing ({formatINR(2000000)})
              </button>
              {[200, 300, 600, 1000].map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ action: "set_ticket_price", payload: { price: p } })}
                  className={`rounded-xl px-3 py-2 text-xs font-black border disabled:opacity-50 ${data.ticket_price === p ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 border-slate-200"}`}
                >
                  ₹{p}
                </button>
              ))}
            </section>

            {data.exhibits.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Displayed Collection ({data.exhibits.length})</h3>
                <div className="space-y-2">
                  {data.exhibits.map((e: any) => (
                    <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{e.emoji}</span>
                        <div>
                          <div className="text-sm font-black text-slate-800">
                            {e.name}{" "}
                            {e.appraised && (
                              <span className={`ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-black ${e.is_fake ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                                {e.is_fake ? "FAKE" : "REAL"}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-slate-400">
                            {e.category} · {formatINR(e.appraisal_value)} · Cond {e.condition}%
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        {!e.appraised && (
                          <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "appraise_artifact", payload: { exhibit_id: e.id } })} className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-black text-sky-700 border border-sky-200 disabled:opacity-50">
                            Appraise
                          </button>
                        )}
                        <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "polish_artifact", payload: { exhibit_id: e.id } })} className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-black text-amber-700 border border-amber-200 disabled:opacity-50">
                          Polish {formatINR(e.polish_cost ?? 10000)}
                        </button>
                        <button
                          type="button"
                          disabled={act.isPending}
                          onClick={() =>
                            confirmAction(
                              `Sell ${e.name}?`,
                              "Auction off this exhibit permanently?",
                              "sell_artifact",
                              { exhibit_id: e.id },
                              "Sell Exhibit"
                            )
                          }
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-700 border border-emerald-200 disabled:opacity-50"
                        >
                          Sell
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Acquire Auction Artifacts</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.catalog.map((a: any) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ action: "buy_artifact", payload: { artifact_id: a.id } })}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{a.emoji}</span>
                      <div>
                        <div className="text-sm font-black text-slate-800">{a.name}</div>
                        <div className="text-[11px] font-bold text-purple-600">{a.category}</div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-slate-700">{formatINR(a.cost)}</span>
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
