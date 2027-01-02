"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function CasinoPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "casino",
    queryKey: "v3-casino",
    defaultIcon: "casino",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Casino Resort." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="casino" data={data} title="Casino Resort" icon="casino" backHref="/office/empires" accentColor="#B91C1C" />

        {!data.open ? (
          <section className="rounded-[24px] border border-red-100 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🎰</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Open Your Own Grand Casino</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Install VIP game rooms, tune your house win rate, book headline acts, and dodge Gambling Board audits!
            </p>
            <button
              type="button"
              onClick={() => act.mutate({ action: "open_casino" })}
              disabled={act.isPending}
              className="mt-4 rounded-2xl bg-red-600 px-6 py-3 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-50"
            >
              Open Casino — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-red-100 bg-red-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-red-700">Est. Profit/Yr</div>
                <div className="mt-1 text-sm font-black text-slate-800">{formatINR(data.est_yearly_profit)}</div>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-700">House Edge</div>
                <div className="mt-1 text-sm font-black text-slate-800">{data.house_edge}%</div>
              </div>
              <div className="rounded-2xl border border-purple-100 bg-purple-50/60 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">Hype</div>
                <div className="mt-1 text-sm font-black text-slate-800">{data.hype}/100</div>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Set House Win Rate (&gt;57% Risks Audit!)</h3>
              <div className="flex flex-wrap gap-2">
                {[50, 52, 55, 58, 61].map((e) => (
                  <button
                    key={e}
                    type="button"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ action: "set_house_edge", payload: { edge: e } })}
                    className={`rounded-xl px-4 py-2 text-xs font-black border disabled:opacity-50 ${data.house_edge === e ? "bg-red-600 text-white border-red-600" : "bg-white text-slate-600 border-slate-200"}`}
                  >
                    {e}%
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Install Game Rooms ({data.games.length} live)</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.game_catalog.map((g: any) => (
                  <button
                    key={g.id}
                    type="button"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ action: "install_game", payload: { game_id: g.id } })}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{g.emoji}</span>
                      <div>
                        <div className="text-sm font-black text-slate-800">{g.name}</div>
                        <div className="text-[11px] font-bold text-emerald-600">+{formatINR(g.yearly_rev)}/yr base</div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-slate-700">{formatINR(g.cost)}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Book Headline Acts</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.act_catalog.map((a: any) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ action: "book_act", payload: { act_id: a.id } })}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{a.emoji}</span>
                      <div>
                        <div className="text-sm font-black text-slate-800">{a.name}</div>
                        <div className="text-[11px] font-bold text-purple-600">+{a.hype_boost} Hype</div>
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
