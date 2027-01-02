"use client";

import type { ComponentProps } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import PhaseHeader from "@/app/components/PhaseHeader";
import { apiClient } from "@/lib/apiClient";
import { formatINR } from "@/lib/format";
import { invalidateCharacterCaches, syncOutcomeToCache } from "@/lib/querySync";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";

type SimData = {
  read_only?: boolean;
  lock_reason?: string | null;
  can_close?: boolean;
  close_label?: string;
  close_payout?: number;
} | null | undefined;

/** PhaseHeader + engine-driven lock banner + voluntary "Close Enterprise" button (single source: dashboard JSON). */
export default function SimPageHeader({
  sim,
  data,
  ...header
}: { sim: string; data: SimData } & ComponentProps<typeof PhaseHeader>) {
  const charId = useCharacterStore((s) => s.charId);
  const showPopup = usePopupStore((s) => s.showPopup);
  const showScenario = usePopupStore((s) => s.showScenario);
  const queryClient = useQueryClient();

  const close = useMutation({
    mutationFn: async () => (await apiClient.post(`/v3/${charId}/${sim}/close`, {})).data,
    onSuccess: (res: any) => {
      if (!charId) return;
      syncOutcomeToCache(queryClient, charId, res);
      invalidateCharacterCaches(queryClient, charId, []);
      queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("v3-") });
      if (res?.body || res?.title) showPopup(res.body || res.title, res.title || "Closed!", res.icon || "storefront");
    },
    onError: (err: unknown) => {
      const e = err as AxiosError<{ detail?: string }>;
      showPopup(e?.response?.data?.detail || "Could not close — please try again.", "Oops!", "error");
    },
  });

  const confirmClose = () =>
    showScenario(
      `${data?.close_label ?? "Close Enterprise"}?`,
      `This is permanent. You receive ${formatINR(data?.close_payout ?? 0)} in cash.`,
      [
        { label: data?.close_label ?? "Close", slug: "confirm", variant: "danger" },
        { label: "Cancel", slug: "cancel", variant: "muted" },
      ],
      (slug) => {
        if (slug === "confirm") close.mutate();
      },
      "storefront"
    );

  return (
    <>
      <PhaseHeader {...header} />
      {data?.read_only && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">
          <span className="material-symbols-outlined text-base">lock</span>
          {data.lock_reason ?? "Read-only right now."}
        </div>
      )}
      {data?.can_close && !data.read_only && (
        <button
          type="button"
          disabled={close.isPending}
          onClick={confirmClose}
          className="w-full rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-black text-rose-700 disabled:opacity-50"
        >
          🚪 {data.close_label ?? "Close Enterprise"} · {formatINR(data.close_payout ?? 0)}
        </button>
      )}
    </>
  );
}
