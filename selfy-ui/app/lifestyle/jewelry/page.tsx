"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function JewelryPage() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "jewelry",
    queryKey: "v4-jewelry",
    defaultIcon: "diamond",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Jewelry." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
        <SimPageHeader sim="jewelry" data={data} title="Jewelry & Vault" icon="diamond" backHref="/finances" accentColor="#0EA5E9" />

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase text-slate-500">Fine Jewelry Boutique</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.catalog.map((it: any) => (
              <button key={it.id} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "buy_jewelry", payload: { item_id: it.id } })} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs disabled:opacity-50">
                <div>
                  <div className="text-sm font-black text-slate-800">{it.emoji} {it.name}</div>
                  <div className="text-[11px] font-bold text-slate-400">{it.metal} · {it.carat}</div>
                </div>
                <span className="text-xs font-black text-slate-700">{formatINR(it.cost)}</span>
              </button>
            ))}
          </div>
        </section>

        {data.owned.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-black uppercase text-slate-500">Your Vault ({data.owned.length})</h3>
            {data.owned.map((o: any) => (
              <div key={o.id} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                <div className="text-sm font-black text-slate-800">{o.emoji} {o.name} <span className="text-xs font-bold text-slate-400">({o.condition}%)</span></div>
                <div className="flex gap-1.5">
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "polish_jewelry", payload: { owned_id: o.id } })} className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-black text-amber-700 border border-amber-200 disabled:opacity-50">Polish {formatINR(o.polish_cost ?? 8000)}</button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Sell ${o.name}?`,
                        "Sell this piece from your vault for cash?",
                        "sell_jewelry",
                        { owned_id: o.id },
                        "Sell Piece"
                      )
                    }
                    className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-700 border border-emerald-200 disabled:opacity-50"
                  >
                    Sell
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase text-slate-500">Black Market Vendors (Haggle Risk!)</h3>
          <div className="grid grid-cols-2 gap-2">
            {data.vendors.map((v: any) => (
              <button key={v.id} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "black_market_haggle", payload: { vendor: v.id } })} className="flex items-center justify-between rounded-2xl border border-red-100 bg-white p-3 text-left shadow-xs disabled:opacity-50">
                <span className="text-xs font-black text-slate-800">{v.emoji} {v.name}</span>
                <span className="text-[11px] font-black text-red-600">{formatINR(v.price)}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
