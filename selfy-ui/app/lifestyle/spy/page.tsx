"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function SpyPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "spy",
    queryKey: "v4-spy",
    defaultIcon: "security",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Spy Agency HQ." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="spy" data={data} title="Spy Agency HQ" icon="security" backHref="/office/empires" accentColor="#334155" />

        {!data.open ? (
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 text-center shadow-xs">
            <div className="text-5xl">🕵️</div>
            <h2 className="mt-3 text-xl font-black text-slate-800">Launch Your Spy Agency</h2>
            <p className="mt-1 text-sm font-medium text-slate-500">Recruit named operatives, equip gadgets, run ops, hack rivals, and expose double-agent moles.</p>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "open_hq" })} className="mt-4 rounded-2xl bg-slate-800 px-6 py-3 text-sm font-black text-white disabled:opacity-50">
              Open HQ — {formatINR(data.open_cost)}
            </button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-black uppercase text-slate-500">Agents</div>
                <div className="text-base font-black text-slate-800">{data.agents.length}</div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50 p-3">
                <div className="text-[10px] font-black uppercase text-sky-700">Gadgets</div>
                <div className="text-base font-black text-slate-800">{data.gadgets.length}/6</div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
                <div className="text-[10px] font-black uppercase text-emerald-700">Ops Won</div>
                <div className="text-base font-black text-slate-800">{data.missions_won}</div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2">
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "recruit_agent" })} className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-black text-white disabled:opacity-50">+ Recruit Agent (₹2L)</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "hack_rival" })} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-black text-sky-700 disabled:opacity-50">Hack Rival Agency</button>
              <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "expose_mole" })} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-black text-red-700 disabled:opacity-50">Sweep for Moles</button>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase text-slate-500">Launch Operations</h3>
              <div className="grid grid-cols-2 gap-2">
                {["stealth", "honeypot", "hacking", "assassination"].map((m) => (
                  <button key={m} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "run_mission", payload: { mission_type: m } })} className="rounded-2xl border border-slate-100 bg-white p-3 text-left text-sm font-black capitalize text-slate-800 shadow-xs disabled:opacity-50">
                    🎯 {m} Op
                  </button>
                ))}
              </div>
            </section>

            {data.agents.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase text-slate-500">Active Roster</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.agents.map((a: any) => (
                    <div key={a.id} className="rounded-2xl border border-slate-100 bg-white p-3 shadow-xs">
                      <div className="text-sm font-black text-slate-800">🕶️ {a.name}</div>
                      <div className="text-[11px] font-bold text-slate-400">{a.spec} · Skill {a.skill}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="text-xs font-black uppercase text-slate-500">Gadget Armory</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.gadget_catalog.map((g: any) => {
                  const owned = data.gadgets.includes(g.id);
                  return (
                    <button key={g.id} type="button" disabled={owned || act.isPending} onClick={() => act.mutate({ action: "buy_gadget", payload: { gadget_id: g.id } })} className={`flex items-center justify-between rounded-2xl border p-3 text-left shadow-xs disabled:opacity-50 ${owned ? "border-emerald-200 bg-emerald-50/50" : "border-slate-100 bg-white"}`}>
                      <span className="text-sm font-black text-slate-800">{g.emoji} {g.name}</span>
                      <span className="text-xs font-black text-slate-600">{owned ? "Owned" : formatINR(g.cost)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
