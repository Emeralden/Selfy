"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import LifestyleActionStrip from "@/app/components/LifestyleActionStrip";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

const STARTUP_EXTRA_ACTIONS = new Set(["launch_startup"]);

export default function StartupErpPage() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "startup_erp",
    queryKey: "v3-erp",
    defaultIcon: "analytics",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Startup ERP." onRetry={() => refetch()} /></div>;
  const bs = data.projected_balance_sheet;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="startup_erp" data={data} title="Startup ERP 2.0" icon="analytics" backHref="/office/empires" accentColor="#4F46E5" />

        <section className="rounded-[24px] border border-indigo-100 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-indigo-700">Annual Projected P&amp;L</h2>
            <span className={`text-sm font-black ${bs.net_profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
              Net: {formatINR(bs.net_profit)}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-bold text-slate-600 sm:grid-cols-4">
            <div className="rounded-xl bg-emerald-50 p-2">Rev<div className="text-slate-800">{formatINR(bs.revenue)}</div></div>
            <div className="rounded-xl bg-amber-50 p-2">COGS<div className="text-slate-800">{formatINR(bs.cogs)}</div></div>
            <div className="rounded-xl bg-sky-50 p-2">Mktg<div className="text-slate-800">{formatINR(bs.marketing)}</div></div>
            <div className="rounded-xl bg-rose-50 p-2">Payroll<div className="text-slate-800">{formatINR(bs.payroll)}</div></div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs font-black text-slate-600">Headcount: {data.headcount}</span>
            <div className="flex gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "set_headcount", payload: { delta: -5 } })} className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-black text-rose-700 disabled:opacity-50">-5 Staff</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "set_headcount", payload: { delta: 5 } })} className="rounded-xl bg-indigo-600 px-3 py-1 text-xs font-black text-white disabled:opacity-50">+5 Staff</button>
            </div>
          </div>
        </section>

        {data.products.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Product Portfolio ({data.products.length})</h3>
            {data.products.map((p: any) => (
              <div key={p.id} className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-black text-slate-800">{p.emoji} {p.name}</div>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Sunset ${p.name}?`,
                        "Permanently shut down this product line?",
                        "delete_product",
                        { product_id: p.id },
                        "Sunset Product"
                      )
                    }
                    className="text-[11px] font-black text-rose-500 disabled:opacity-50"
                  >
                    Sunset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-black">
                  {[1, 2, 3].map((t) => (
                    <button key={t} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "update_product", payload: { product_id: p.id, price_tier: t } })}
                      className={`rounded-lg border px-2 py-1 disabled:opacity-50 ${p.price_tier === t ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600 border-slate-200"}`}>
                      Price T{t}
                    </button>
                  ))}
                  {[1, 2, 3].map((q) => (
                    <button key={q} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "update_product", payload: { product_id: p.id, supplier_quality: q } })}
                      className={`rounded-lg border px-2 py-1 disabled:opacity-50 ${p.supplier_quality === q ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-600 border-slate-200"}`}>
                      Qual T{q}
                    </button>
                  ))}
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "update_product", payload: { product_id: p.id, marketing: Math.min(500000, p.marketing + 50000) } })}
                    className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-sky-700 disabled:opacity-50">
                    +₹50K Mktg ({formatINR(p.marketing)})
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Launch New Product</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.templates.map((t: any) => (
              <button
                key={t.id}
                type="button"
                disabled={act.isPending}
                onClick={() => act.mutate({ action: "add_product", payload: { template_id: t.id } })}
                className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{t.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-slate-800">{t.name}</div>
                    <div className="text-[10px] font-bold text-slate-400">Base Demand {formatINR(t.base_demand)}</div>
                  </div>
                </div>
                <span className="text-xs font-black text-indigo-700">{formatINR(t.launch_cost)}</span>
              </button>
            ))}
          </div>
        </section>

        <LifestyleActionStrip
          actionIds={STARTUP_EXTRA_ACTIONS}
          title="Founder Actions"
          idPrefix="startup-extra"
          popupIcon="rocket_launch"
        />
      </main>
    </div>
  );
}
