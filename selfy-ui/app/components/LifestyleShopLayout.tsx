"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import Header from "@/app/components/Header";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";
import { apiClient } from "@/lib/apiClient";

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

type InvestmentHolding = {
  id: string;
  name: string;
  type: string;
  purchase_price: number;
  current_value: number;
  purchased_at_age: number;
};

type DebtHolding = {
  id: string;
  type: string;
  principal: number;
  remaining_balance: number;
  interest_rate: number;
};

type CatalogResponse = {
  cash: number;
  age: number;
  groups: CatalogGroup[];
  investments?: InvestmentHolding[];
  debts?: DebtHolding[];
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
  section: "bazaar" | "estate" | "leisure";
  title: string;
  icon: string;
  color: string;
  tintBg: string;
  glow: string;
  actionForItem: (groupKind: string | null | undefined, item: CatalogItem, mode?: "cash" | "emi") => ActionSpec;
  actionLabel: (groupKind: string | null | undefined, item: CatalogItem) => string;
};

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const titleCase = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function LifestyleShopLayout({
  section,
  title,
  icon,
  color,
  tintBg,
  glow,
  actionForItem,
  actionLabel,
}: LifestyleSectionProps) {
  const queryClient = useQueryClient();
  const charId = useCharacterStore((s) => s.charId) ?? "";
  const showPopup = usePopupStore((s) => s.showPopup);

  const { data, isLoading } = useQuery<CatalogResponse>({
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
    },
    onError: (err) => {
      const detail = (err as AxiosError<{ detail?: string }>).response?.data?.detail;
      showPopup(detail ?? "Action failed.", "Oops!", "error");
    },
  });

  const cash = data?.cash ?? 0;
  const investments = data?.investments ?? [];
  const debts = data?.debts ?? [];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />

      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Header */}
        <header className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/70 px-5 py-3 shadow-sm backdrop-blur-xl">
          <div className="absolute inset-0 bg-linear-to-br from-white/40 via-transparent to-slate-100/40" />
          <div className="relative flex items-center justify-center">
            <Link href="/lifestyle" className="absolute left-0">
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-xl shadow-inner transition-all duration-150 hover:opacity-80 active:scale-95"
                style={{ background: `${color}12`, border: `1px solid ${color}20` }}
              >
                <span className="material-symbols-outlined text-on-surface-variant">arrow_back</span>
              </button>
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
            {section !== "leisure" && (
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

        {isLoading && (
          <div className="rounded-3xl border border-slate-100 bg-white/70 px-5 py-10 text-center text-sm font-bold text-slate-400">
            Loading {title.toLowerCase()}...
          </div>
        )}

        {/* Estate holdings: active investments & debts */}
        {section === "estate" && investments.length > 0 && (
          <section className="space-y-2.5">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">Your Investments</h2>
              <p className="text-[11px] font-semibold text-slate-400">Cash out anytime at current market value.</p>
            </div>
            {investments.map((inv) => {
              const delta = inv.current_value - inv.purchase_price;
              return (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-3 rounded-3xl border border-indigo-100 bg-white/85 px-4 py-3.5 shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-black text-slate-800">{inv.name}</p>
                    <p className="text-[11px] font-semibold text-slate-400">
                      {titleCase(inv.type)} · Bought at {formatINR(inv.purchase_price)} (Age {inv.purchased_at_age})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[14px] font-black text-slate-800">{formatINR(inv.current_value)}</p>
                    <p className={`text-[11px] font-bold ${delta >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
                      {delta >= 0 ? "+" : ""}{formatINR(delta)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={txMutation.isPending}
                    onClick={() => txMutation.mutate({ endpoint: `/lifestyle/{charId}/estate/sell/${inv.id}` })}
                    className="rounded-2xl bg-indigo-50 px-3.5 py-2 text-xs font-black text-indigo-600 transition active:scale-95 disabled:opacity-50"
                  >
                    Sell
                  </button>
                </div>
              );
            })}
          </section>
        )}

        {section === "estate" && debts.length > 0 && (
          <section className="space-y-2.5">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-rose-600">Active Debts</h2>
              <p className="text-[11px] font-semibold text-slate-400">Compounds annually on Age Up.</p>
            </div>
            {debts.map((debt) => (
              <div
                key={debt.id}
                className="flex items-center justify-between gap-3 rounded-3xl border border-rose-100 bg-rose-50/50 px-4 py-3.5 shadow-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-black text-slate-800">{titleCase(debt.type)}</p>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {debt.interest_rate}%/yr · Principal {formatINR(debt.principal)}
                  </p>
                </div>
                <p className="text-[14px] font-black text-rose-600">{formatINR(debt.remaining_balance)}</p>
                <button
                  type="button"
                  disabled={txMutation.isPending || cash <= 0}
                  onClick={() => txMutation.mutate({ endpoint: `/lifestyle/{charId}/estate/repay/${debt.id}` })}
                  className="rounded-2xl bg-rose-500 px-3.5 py-2 text-xs font-black text-white transition active:scale-95 disabled:opacity-45"
                >
                  Repay
                </button>
              </div>
            ))}
          </section>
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
                const statPills = Object.entries(item.stats || {}).map(
                  ([k, v]) => `${v > 0 ? "+" : ""}${v} ${titleCase(k)}`
                );
                const hasMetadata =
                  (interactive && statPills.length > 0) ||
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

                        {/* Metadata & stat pills */}
                        {hasMetadata && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {interactive &&
                              statPills.map((pill) => (
                                <span
                                  key={pill}
                                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-600"
                                >
                                  {pill}
                                </span>
                              ))}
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
                            className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-black text-rose-600 transition active:scale-95 disabled:opacity-45"
                          >
                            EMI ({formatINR(item.emi_down!)} down · {item.emi_rate}%) 📉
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

        <div className="pb-6" />
      </main>
    </div>
  );
}
