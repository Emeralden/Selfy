"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import LifestyleActionStrip from "@/app/components/LifestyleActionStrip";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

const MARKET_EXTRA_ACTIONS = new Set(["read_dalal_street_news"]);

export default function MarketPage() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "market",
    queryKey: "v3-market",
    defaultIcon: "trending_up",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Stock Market." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="market" data={data} title="Stock Market" icon="trending_up" backHref="/finances" accentColor="#0284C7" />

        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3 text-center">
            <div className="text-[10px] font-black uppercase tracking-wider text-sky-700">Portfolio Value</div>
            <div className="mt-1 text-base font-black text-slate-800">{formatINR(data.portfolio_value)}</div>
          </div>
          <button
            type="button"
            disabled={act.isPending}
            onClick={() => {
              if (data.advisor_hired) {
                confirmAction(
                  "Fire Financial Advisor?",
                  "You will lose the +4% annual drift boost on your equities.",
                  "toggle_advisor",
                  {},
                  "Fire Advisor"
                );
              } else {
                act.mutate({ action: "toggle_advisor" });
              }
            }}
            className={`rounded-2xl border p-3 text-center font-black shadow-xs disabled:opacity-50 ${data.advisor_hired ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-700"}`}
          >
            <div className="text-[10px] uppercase tracking-wider">Financial Advisor</div>
            <div className="mt-1 text-sm">{data.advisor_hired ? "Active (Fire)" : "Hire (₹1L)"}</div>
          </button>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Live Equities</h3>
          <div className="space-y-2">
            {data.tickers.map((t: any) => {
              const price = data.prices[t.symbol] ?? t.base_price;
              const held = data.holdings[t.symbol]?.shares ?? 0;
              return (
                <div key={t.symbol} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{t.emoji}</span>
                    <div>
                      <div className="text-sm font-black text-slate-800">{t.symbol} · {t.name}</div>
                      <div className="text-[11px] font-bold text-slate-400">
                        {formatINR(price)}/share {held > 0 ? `· Own ${held}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "buy_stock", payload: { symbol: t.symbol, shares: 10 } })} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-700 border border-emerald-200 disabled:opacity-50">
                      +10
                    </button>
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "buy_stock", payload: { symbol: t.symbol, shares: 100 } })} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white disabled:opacity-50">
                      +100
                    </button>
                    {held > 0 && (
                      <button
                        type="button"
                        disabled={act.isPending}
                        onClick={() =>
                          confirmAction(
                            `Sell all ${held} ${t.symbol}?`,
                            `Liquidate all ${held} shares for ${formatINR(held * price)}?`,
                            "sell_stock",
                            { symbol: t.symbol, shares: held },
                            "Sell All"
                          )
                        }
                        className="rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-black text-red-700 border border-red-200 disabled:opacity-50"
                      >
                        Sell All
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Bonds ({data.bonds.length} held)</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.bond_catalog.map((b: any) => (
              <button
                key={b.id}
                type="button"
                disabled={act.isPending}
                onClick={() => act.mutate({ action: "buy_bond", payload: { bond_id: b.id } })}
                className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{b.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-slate-800">{b.name}</div>
                    <div className="text-[11px] font-bold text-sky-600">{(b.yield_rate * 100).toFixed(1)}%/yr coupon</div>
                  </div>
                </div>
                <span className="text-xs font-black text-slate-700">{formatINR(b.price)}</span>
              </button>
            ))}
          </div>
        </section>

        <LifestyleActionStrip
          actionIds={MARKET_EXTRA_ACTIONS}
          title="Market Intel"
          idPrefix="market-extra"
          popupIcon="trending_up"
        />
      </main>
    </div>
  );
}
