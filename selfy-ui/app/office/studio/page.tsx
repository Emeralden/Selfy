"use client";

import Header from "@/app/components/Header";
import SimPageHeader from "@/app/components/SimPageHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { formatINR } from "@/lib/format";
import { useV3Sim } from "@/lib/useV3Sim";

export default function StudioPage() {
  const { data, isLoading, isError, refetch, act } = useV3Sim({
    sim: "studio",
    queryKey: "v4-studio",
    defaultIcon: "movie",
  });

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]"><Header /><ErrorState message="Could not load Career Studio." onRetry={() => refetch()} /></div>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />
      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <SimPageHeader sim="studio" data={data} title="Career Studio" icon="movie" backHref="/office/empires" accentColor="#EC4899" />

        <section className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl border border-pink-100 bg-pink-50 p-3">
            <div className="text-[10px] font-black uppercase text-pink-700">Films/TV</div>
            <div className="text-base font-black text-slate-800">{data.films.length}</div>
          </div>
          <div className="rounded-2xl border border-purple-100 bg-purple-50 p-3">
            <div className="text-[10px] font-black uppercase text-purple-700">Albums</div>
            <div className="text-base font-black text-slate-800">{data.albums.length}</div>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-3">
            <div className="text-[10px] font-black uppercase text-amber-700">Rings</div>
            <div className="text-base font-black text-slate-800">{data.rings}</div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase text-slate-500">Entertainment Studio</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "shoot_project", payload: { title: "Midnight Run", format: "movie" } })} className="rounded-xl bg-pink-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">🎬 Shoot Movie</button>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "shoot_project", payload: { title: "City Pulse S1", format: "tv_series" } })} className="rounded-xl border border-pink-200 bg-white px-4 py-2 text-xs font-black text-pink-700 disabled:opacity-50">📺 TV Season</button>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "record_album", payload: { title: "Neon Nights", genre: "Pop" } })} className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">🎵 Record Album</button>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "form_band" })} className="rounded-xl border border-purple-200 bg-white px-4 py-2 text-xs font-black text-purple-700 disabled:opacity-50">🎸 Form Band</button>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase text-slate-500">Pro Sports · {data.team}</h3>
          <div className="flex flex-wrap gap-2">
            {["cardio", "strength", "practice"].map((s) => (
              <button key={s} type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "train_athlete", payload: { stat: s } })} className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-black capitalize text-emerald-700 disabled:opacity-50">
                Train {s} ({data.skills[s] ?? 30})
              </button>
            ))}
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "play_championship" })} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-white disabled:opacity-50">🏆 Play Finals</button>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate({ action: "request_trade" })} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-black text-sky-700 disabled:opacity-50">🔁 Request Trade</button>
          </div>
        </section>

        {data.albums.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-black uppercase text-slate-500">Discography</h3>
            {data.albums.map((a: any) => (
              <div key={a.id} className="flex justify-between rounded-2xl border border-slate-100 bg-white p-3 text-sm font-black text-slate-800 shadow-xs">
                <span>🎵 {a.title} ({a.cert})</span>
                <span className="text-emerald-600">{formatINR(a.payout)}</span>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
