"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "@/app/components/Header";
import ErrorState from "@/app/components/ErrorState";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { formatINR } from "@/lib/format";

export type CatalogItem = {
  id: string;
  label: string;
  description: string;
  emoji: string;
  price: number;
  min_age: number;
  max_age: number | null;
  stats: Record<string, number>;
  upkeep: number;
  has_emi: boolean;
  emi_down: number | null;
  emi_rate: number | null;
  can_afford_emi: boolean;
  principal: number | null;
  interest_rate: number | null;
  parent_approval: boolean;
  backlash_risk: boolean;
  locked_age: boolean;
  can_afford: boolean;
  available: boolean;
  lock_reason: string | null;
};

export type CatalogGroup = {
  id: string;
  title: string;
  subtitle: string;
  kind?: string | null;
  items: CatalogItem[];
};

type CatalogResponse = {
  cash: number;
  age: number;
  groups: CatalogGroup[];
};

type TxResponse = {
  title: string;
  body: string;
  icon: string;
};

type ActionSpec = {
  endpoint: string;
  body?: Record<string, unknown>;
};

export type LifestyleSectionProps = {
  section: "bazaar";
  title: string;
  icon: string;
  color: string;
  tintBg: string;
  glow: string;
  backHref?: string;
  footer?: ReactNode;
  actionForItem: (groupKind: string | null | undefined, item: CatalogItem, mode?: "cash" | "emi") => ActionSpec;
  actionLabel: (groupKind: string | null | undefined, item: CatalogItem) => string;
};

export default function LifestyleShopLayout({
  section,
  title,
  icon,
  color,
  tintBg,
  glow,
  backHref = "/lifestyle",
  footer,
  actionForItem,
  actionLabel,
}: LifestyleSectionProps) {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);

  const { data, isLoading, isError, refetch } = useQuery<CatalogResponse>({
    queryKey: ["lifestyle-catalog", charId, section],
    queryFn: async () => (await apiClient.get(`/lifestyle/${charId}/catalog`, { params: { section } })).data,
    enabled: !!charId,
  });

  const txMutation = useMutation<TxResponse, Error, ActionSpec>({
    mutationFn: async ({ endpoint, body }) =>
      (await apiClient.post(endpoint.replace("{charId}", charId), body)).data,
    onSuccess: (res) => {
      showPopup(res.body, res.title, res.icon || icon);
      queryClient.invalidateQueries({ queryKey: ["character", charId] });
      queryClient.invalidateQueries({ queryKey: ["lifestyle-catalog", charId, section] });
      queryClient.invalidateQueries({ queryKey: ["events", charId] });
      queryClient.invalidateQueries({ queryKey: ["net-worth", charId] });
      queryClient.invalidateQueries({ queryKey: ["finances", charId] });
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Action failed.", "Oops!", "error");
    },
  });

  const cash = data?.cash ?? 0;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />

      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Header */}
        <header className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/70 px-5 py-3 shadow-sm backdrop-blur-xl">
          <div className="absolute inset-0 bg-linear-to-br from-white/40 via-transparent to-slate-100/40" />
          <div className="relative flex items-center justify-center">
            <Link
              href={backHref}
              aria-label="Go back"
              className="absolute left-0 flex h-9 w-9 items-center justify-center rounded-xl shadow-inner transition-all duration-150 hover:opacity-80 active:scale-95"
              style={{ background: `${color}12`, border: `1px solid ${color}20` }}
            >
              <span className="material-symbols-outlined text-on-surface-variant">arrow_back</span>
            </Link>

            <h1 className="text-2xl font-black tracking-tight text-slate-800/95">{title}</h1>

            <div
              className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-2xl shadow-inner"
              style={{ background: `${color}12`, border: `1px solid ${color}20` }}
            >
              <span className="material-symbols-outlined text-lg" style={{ color }}>
                {icon}
              </span>
            </div>
          </div>
        </header>

        {/* Cash + Age bar */}
        <div
          className="flex items-center justify-between rounded-3xl px-5 py-3.5 shadow-sm"
          style={{
            background: tintBg,
            border: `1.5px solid ${color}24`,
            boxShadow: `0 4px 18px -8px ${glow}, inset 0 1px 0 rgba(255,255,255,0.85)`,
          }}
        >
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Available Cash</p>
            <p className={`text-xl font-black tracking-tight ${cash < 0 ? "text-rose-600" : "text-slate-800"}`}>
              {formatINR(cash)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {backHref !== "/finances" && (
              <Link
                href="/finances"
                className="rounded-xl bg-white/80 px-3 py-1.5 text-[11px] font-black text-slate-700 shadow-xs transition hover:bg-white"
              >
                Finances
              </Link>
            )}
            <span className="rounded-xl bg-white/80 px-3 py-1.5 text-[11px] font-black text-slate-600">
              Age {data?.age ?? "—"}
            </span>
          </div>
        </div>

        {isError && (
          <ErrorState message={`Could not load ${title.toLowerCase()}.`} onRetry={() => refetch()} />
        )}

        {isLoading && (
          <div className="rounded-3xl border border-slate-100 bg-white/70 px-5 py-10 text-center text-sm font-bold text-slate-400">
            Loading {title.toLowerCase()}...
          </div>
        )}

        {/* Catalog groups */}
        {(data?.groups ?? []).map((group) => (
          <section key={group.id} className="space-y-3">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">{group.title}</h2>
              <p className="text-[11px] font-semibold text-slate-400">{group.subtitle}</p>
            </div>

            <div className="flex flex-col gap-3">
              {group.items.map((item) => {
                const showEmi = item.has_emi && item.emi_down != null && item.can_afford_emi;
                const interactive = item.available || showEmi;
                const hasMetadata =
                  item.upkeep > 0 ||
                  Boolean(item.lock_reason);

                return (
                  <div
                    key={item.id}
                    id={`${section}-item-${item.id}`}
                    className={`rounded-3xl border bg-white/90 p-4 shadow-xs transition-all ${
                      interactive ? "border-slate-100" : "border-slate-200/70 bg-slate-100/80 opacity-60 grayscale-[35%]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl"
                        style={{ background: `${color}14`, border: `1.5px solid ${color}25` }}
                      >
                        {item.emoji}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[15px] font-black tracking-tight text-slate-800">{item.label}</p>
                          <span className="text-[13px] font-black text-slate-700">
                            {item.price > 0 ? formatINR(item.price) : `+${formatINR(item.principal ?? 0)}`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{item.description}</p>

                        {/* Metadata */}
                        {hasMetadata && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.upkeep > 0 && (
                              <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                                Upkeep {formatINR(item.upkeep)}/yr
                              </span>
                            )}
                            {item.lock_reason && (
                              <span className="rounded-lg bg-slate-200/90 px-2 py-0.5 text-[10px] font-black text-slate-600">
                                🔒 {item.lock_reason}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action buttons */}
                    {(showEmi || item.available) && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        {showEmi && (
                          <button
                            type="button"
                            id={`${section}-emi-${item.id}`}
                            disabled={txMutation.isPending}
                            onClick={() => txMutation.mutate(actionForItem(group.kind, item, "emi"))}
                            className={`rounded-2xl border px-3.5 py-2 text-xs font-black transition active:scale-95 disabled:opacity-45 ${
                              group.kind === "property"
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-rose-200 bg-rose-50 text-rose-600"
                            }`}
                          >
                            {group.kind === "property"
                              ? `Mortgage (${formatINR(item.emi_down!)} · ${item.emi_rate}%) 🏡`
                              : `EMI (${formatINR(item.emi_down!)} down · ${item.emi_rate}%) 📉`}
                          </button>
                        )}
                        {item.available && (
                          <button
                            type="button"
                            id={`${section}-buy-${item.id}`}
                            disabled={txMutation.isPending}
                            onClick={() => txMutation.mutate(actionForItem(group.kind, item, "cash"))}
                            className="rounded-2xl px-4 py-2 text-xs font-black text-white transition active:scale-95 disabled:opacity-50"
                            style={{ background: color }}
                          >
                            {actionLabel(group.kind, item)}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {footer}

        <div className="pb-6" />
      </main>
    </div>
  );
}
