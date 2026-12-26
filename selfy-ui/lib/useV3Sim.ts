"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { apiClient } from "@/lib/apiClient";
import { invalidateCharacterCaches, syncOutcomeToCache } from "@/lib/querySync";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";

interface UseV3SimOptions {
  sim: string;
  queryKey?: string;
  defaultIcon?: string;
  extraInvalidate?: ReadonlyArray<ReadonlyArray<unknown>>;
  onSuccess?: (res: any) => void;
}

export function useV3Sim<TData = any>({
  sim,
  queryKey,
  defaultIcon = "auto_awesome",
  extraInvalidate = [],
  onSuccess,
}: UseV3SimOptions) {
  const charId = useCharacterStore((s) => s.charId);
  const showPopup = usePopupStore((s) => s.showPopup);
  const showScenario = usePopupStore((s) => s.showScenario);
  const queryClient = useQueryClient();
  const qKey = queryKey ?? `v3-${sim}`;

  const query = useQuery<TData>({
    queryKey: [qKey, charId],
    queryFn: async () => (await apiClient.get(`/v3/${charId}/${sim}`)).data,
    enabled: !!charId,
  });

  const act = useMutation({
    mutationFn: async ({
      action,
      payload = {},
    }: {
      action: string;
      payload?: Record<string, any>;
    }) => (await apiClient.post(`/v3/${charId}/${sim}/${action}`, payload)).data,

    onSuccess: (res: any) => {
      if (charId) {
        syncOutcomeToCache(queryClient, charId, res);
        invalidateCharacterCaches(queryClient, charId, [[qKey, charId], ...extraInvalidate]);
      }

      if (res?.scenarios?.length) {
        usePopupStore.getState().resolveWithScenarios(
          res.scenarios.map((sc: any) => ({ ...sc, icon: sc.icon || defaultIcon }))
        );
      } else if (res?.body || res?.title) {
        showPopup(res.body || res.title, res.title || "Updated!", res.icon || defaultIcon);
      }

      onSuccess?.(res);
    },

    onError: (err: unknown) => {
      const axiosErr = err as AxiosError<{ detail?: string }>;
      showPopup(axiosErr?.response?.data?.detail || "Action failed — please try again.", "Oops!", "error");
    },
  });

  const confirmAction = (
    title: string,
    body: string,
    action: string,
    payload: Record<string, any> = {},
    confirmLabel = "Confirm"
  ) => {
    showScenario(
      title,
      body,
      [
        { label: confirmLabel, slug: "confirm", variant: "danger" },
        { label: "Cancel", slug: "cancel", variant: "muted" },
      ],
      (slug) => {
        if (slug === "confirm") act.mutate({ action, payload });
      },
      defaultIcon
    );
  };

  return {
    charId,
    data: query.data,
    isLoading: !charId || query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    act,
    confirmAction,
  };
}
