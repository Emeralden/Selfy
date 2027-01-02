"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import LifestyleActionStrip from "@/app/components/LifestyleActionStrip";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

const GARAGE_EXTRA_ACTIONS = new Set(["marine_pilot_licenses"]);

export default function GaragePage() {
  const { data, isLoading, isError, refetch, act, confirmAction } = useV3Sim({
    sim: "garage",
    queryKey: "v3-garage",
    defaultIcon: "directions_car",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Racing Garage." onRetry={() => refetch()} /></div>;

  const racingFleet = (data.cars ?? []).filter((c: any) => c.raceable !== false);
  const maintenanceBay = (data.cars ?? []).filter((c: any) => c.raceable === false);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="garage" data={data} title="Racing Garage" icon="directions_car" backHref="/finances" accentColor="#DC2626" />

        {racingFleet.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Racing Fleet ({racingFleet.length})</h3>
            {racingFleet.map((c: any) => (
              <div key={c.id} className="space-y-3 rounded-[24px] border border-slate-100 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{c.emoji}</span>
                    <div>
                      <div className="text-base font-black text-slate-800">{c.name}</div>
                      <div className="text-xs font-bold text-slate-400">Cond {c.condition}% · Value {formatINR(c.value)}</div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px] font-black uppercase text-slate-500">
                  <div>Speed {c.speed}<div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-rose-500" style={{ width: `${c.speed}%` }} /></div></div>
                  <div>Handling {c.handling}<div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-500" style={{ width: `${c.handling}%` }} /></div></div>
                  <div>Armor {c.durability}<div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${c.durability}%` }} /></div></div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Pink-Slip Race ${c.name}? 🏁`,
                        "If you lose, you hand over your car keys permanently!",
                        "race_pink_slip",
                        { car_id: c.id },
                        "Race for Pink Slips"
                      )
                    }
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-50"
                  >
                    🏁 Pink-Slip
                  </button>
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "demolition_derby", payload: { car_id: c.id } })} className="rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-50">💥 Derby</button>
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "repair_car", payload: { car_id: c.id } })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-black text-slate-700 disabled:opacity-50">🔧 Repair {formatINR(c.repair_cost ?? 15000)}</button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Sell ${c.name}?`,
                        "You will remove this car from your garage for cash.",
                        "sell_car",
                        { car_id: c.id },
                        "Sell Car"
                      )
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 disabled:opacity-50"
                  >
                    Sell
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.upgrades.map((u: any) => {
                    const installed = (c.mods ?? []).includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={installed || act.isPending}
                        onClick={() => act.mutate({ action: "tune_car", payload: { car_id: c.id, upgrade_id: u.id } })}
                        className={`rounded-xl px-2.5 py-1 text-[10px] font-black border disabled:opacity-50 ${installed ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-white text-slate-600 border-slate-200"}`}
                      >
                        {u.emoji} {u.label} {installed ? "✓" : formatINR(u.cost)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        )}

        {maintenanceBay.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Maintenance Bay ({maintenanceBay.length})</h3>
            {maintenanceBay.map((c: any) => (
              <div key={c.id} className="space-y-3 rounded-[24px] border border-slate-200 bg-slate-50/70 p-4 shadow-xs">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{c.emoji}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-black text-slate-800">{c.name}</span>
                        <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-slate-700">
                          {String(c.vehicle_class ?? "utility").replaceAll("_", " ")}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-500">Cond {c.condition}% · Value {formatINR(c.value)} · Non-raceable</div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "repair_car", payload: { car_id: c.id } })} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 disabled:opacity-50">🔧 Repair {formatINR(c.repair_cost ?? 15000)}</button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      confirmAction(
                        `Sell ${c.name}?`,
                        "You will sell this vehicle permanently for cash.",
                        "sell_car",
                        { car_id: c.id },
                        "Sell Vehicle"
                      )
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 disabled:opacity-50"
                  >
                    Sell
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Showroom</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.models.map((m: any) => (
              <button
                key={m.id}
                type="button"
                disabled={act.isPending}
                onClick={() => act.mutate({ action: "buy_car", payload: { model_id: m.id } })}
                className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-xs active:scale-[0.98] disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{m.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-slate-800">{m.name}</div>
                    <div className="text-[10px] font-bold text-slate-400">SPD {m.speed} · HDL {m.handling} · ARM {m.durability}</div>
                  </div>
                </div>
                <span className="text-xs font-black text-slate-700">{formatINR(m.price)}</span>
              </button>
            ))}
          </div>
        </section>

        <LifestyleActionStrip
          actionIds={GARAGE_EXTRA_ACTIONS}
          title="Special Licenses"
          idPrefix="garage-extra"
          popupIcon="directions_car"
        />
      </main>
    </div>
  );
}
