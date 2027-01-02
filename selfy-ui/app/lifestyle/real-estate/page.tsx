"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import LifestyleActionStrip from "@/app/components/LifestyleActionStrip";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

const REAL_ESTATE_EXTRA_ACTIONS = new Set(["throw_house_party"]);

export default function RealEstateV3Page() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "real_estate",
    queryKey: "v3-re",
    defaultIcon: "home",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Real Estate." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="real_estate" data={data} title="Real Estate" icon="apartment" backHref="/finances" accentColor="#4F46E5" />

        {data.properties.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Your Portfolio ({data.properties.length})</h3>
            {data.properties.map((p: any) => (
              <div key={p.id} className="space-y-2.5 rounded-[24px] border border-slate-100 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{p.emoji}</span>
                    <div>
                      <div className="text-base font-black text-slate-800">{p.name}</div>
                      <div className="text-xs font-bold text-slate-400">{p.city} · Cond {p.condition}% · {formatINR(p.value)}</div>
                    </div>
                  </div>
                </div>
                {p.tenant ? (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-xs font-bold text-emerald-800">
                    👤 {p.tenant.name} ({p.tenant.job}) · Credit {p.tenant.credit} · Crazy {p.tenant.craziness}% · {formatINR(p.tenant.monthly_rent)}/mo
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs font-bold text-amber-800">
                    Vacant — screen a tenant to collect yearly rent!
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {!p.tenant ? (
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "screen_tenant", payload: { prop_id: p.id } })} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-50">Screen Tenant</button>
                  ) : (
                    <>
                      <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "set_rent", payload: { prop_id: p.id, monthly_rent: p.tenant.monthly_rent + 10000 } })} className="rounded-xl bg-indigo-50 px-3 py-1.5 text-[11px] font-black text-indigo-700 border border-indigo-200 disabled:opacity-50">+₹10K Rent</button>
                      <button
                        type="button"
                        disabled={act.isPending}
                        onClick={() =>
                          confirmAction(
                            `Evict ${p.tenant.name}?`,
                            `Remove the tenant from ${p.name}? The unit will become vacant.`,
                            "evict_tenant",
                            { prop_id: p.id },
                            "Evict Tenant"
                          )
                        }
                        className="rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] font-black text-rose-700 border border-rose-200 disabled:opacity-50"
                      >
                        Evict
                      </button>
                    </>
                  )}
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "renovate_property", payload: { prop_id: p.id } })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-black text-slate-700 disabled:opacity-50">Renovate</button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Flip & Sell ${p.name}?`,
                        "Sell this property permanently for cash?",
                        "flip_property",
                        { prop_id: p.id },
                        "Flip & Sell"
                      )
                    }
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-black text-amber-700 disabled:opacity-50"
                  >
                    Flip & Sell
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Live Property Market</h3>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "refresh_market" })} className="rounded-xl border border-slate-200 bg-white px-3 py-1 text-[11px] font-black text-indigo-600 disabled:opacity-50">↻ Refresh</button>
          </div>
          <div className="grid gap-2">
            {data.market.map((m: any) => (
              <button
                key={m.id}
                type="button"
                disabled={act.isPending}
                onClick={() => act.mutate({ action: "buy_listing", payload: { listing_id: m.id } })}
                className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{m.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-slate-800">{m.name}</div>
                    <div className="text-[11px] font-bold text-slate-400">{m.city} · {m.age_years}y old · Cond {m.condition}% · Rent ~{formatINR(m.base_rent)}/mo</div>
                  </div>
                </div>
                <span className="text-xs font-black text-indigo-700">{formatINR(m.price)}</span>
              </button>
            ))}
          </div>
        </section>

        <LifestyleActionStrip
          actionIds={REAL_ESTATE_EXTRA_ACTIONS}
          title="House Party"
          idPrefix="realty-extra"
          popupIcon="apartment"
        />
      </main>
    </div>
  );
}
