import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { usePopupStore, type QueuedScenario } from "@/app/store/usePopupStore";
import { apiClient } from "@/lib/apiClient";
import { syncOutcomeToCache } from "@/lib/querySync";
import type { ChoiceAction } from "@/app/components/ChoicePicker";

export interface PhaseAction {
  id: string;
  label: string;
  description: string;
  emoji: string;
  theme: string;
  category?: "regular" | "core";
  hub?: string | null;
  route?: string;
  confirm?: {
    min_age?: number;
    title: string;
    body: string;
    confirm_label?: string;
  };
  action_type: "static" | "dynamic" | "choice";
  yearly_limit: number;
  outcomes?: Record<string, { label: string; tone: string }>;
}

export interface ActionResult {
  title: string;
  body: string;
  icon?: string;
  deleted?: boolean;
  unfriend?: boolean;
  character?: any;
  new_events?: { id: string; age: number; text: string }[];
  scenarios?: QueuedScenario[];
  follow_up_scenarios?: QueuedScenario[];
}

interface UseActionHandlerOptions {
  phase: string;
  charId: string;
  charAge?: number;
  endpoint?: string;
  popupIcon?: string;
  extraInvalidate?: string[][];
  onSuccess?: (data: ActionResult) => void;
}

export function useActionHandler({
  phase,
  charId,
  charAge,
  endpoint,
  popupIcon = "auto_awesome",
  extraInvalidate = [],
  onSuccess,
}: UseActionHandlerOptions) {
  const router = useRouter();
  const showPopup = usePopupStore((s) => s.showPopup);
  const showScenario = usePopupStore((s) => s.showScenario);
  const queryClient = useQueryClient();

  const [pendingChoice, setPendingChoice] = useState<ChoiceAction | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);

  const mutation = useMutation<ActionResult, Error, { actionId: string; outcome?: string }>({
    onMutate: ({ actionId }) => {
      setPendingActionId(actionId);
    },
    mutationFn: async ({ actionId, outcome }) =>
      (
        await apiClient.post(endpoint ?? `/${phase}/${charId}/action`, {
          action_name: actionId,
          ...(outcome ? { outcome } : {}),
        })
      ).data,

    onSuccess: (data) => {
      setPendingChoice(null);
      if (data.scenarios && data.scenarios.length > 0) {
        usePopupStore.getState().resolveWithScenarios(
          data.scenarios.map((sc) => ({ ...sc, icon: sc.icon || popupIcon }))
        );
      } else if (data.body || data.title) {
        const primary: QueuedScenario = {
          title: data.title,
          text_base: data.body,
          icon: data.icon || popupIcon,
          choices: [],
        };
        usePopupStore.getState().resolveWithScenarios([
          primary,
          ...(data.follow_up_scenarios ?? []),
        ]);
      }

      syncOutcomeToCache(queryClient, charId, data, true);
      for (const key of extraInvalidate) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      onSuccess?.(data);
    },

    onError: (err: Error) => {
      const axiosError = err as AxiosError<{ detail?: string }>;
      showPopup(axiosError.response?.data?.detail ?? "Something went wrong.", "Oops!", "error");
    },

    onSettled: () => {
      setPendingActionId(null);
    },
  });

  function handleAction(action: PhaseAction, outcome?: string) {
    if (action.route) {
      router.push(action.route);
      return;
    }

    if (outcome) {
      mutation.mutate({ actionId: action.id, outcome });
      return;
    }

    if (action.confirm) {
      const needsConfirm =
        action.confirm.min_age == null || (charAge ?? 0) >= action.confirm.min_age;
      if (needsConfirm) {
        showScenario(
          action.confirm.title,
          action.confirm.body,
          [
            { label: action.confirm.confirm_label ?? "Confirm", slug: "confirm", variant: "danger" },
            { label: "Cancel", slug: "cancel", variant: "muted" },
          ],
          (slug) => {
            if (slug !== "confirm") return;
            if (action.action_type === "choice") {
              setPendingChoice({
                id: action.id,
                label: action.label,
                emoji: action.emoji,
                theme: action.theme,
                description: action.description,
                outcomes: action.outcomes ?? {},
              });
            } else {
              mutation.mutate({ actionId: action.id });
            }
          },
          popupIcon
        );
        return;
      }
    }

    if (action.action_type === "choice") {
      setPendingChoice({
        id: action.id,
        label: action.label,
        emoji: action.emoji,
        theme: action.theme,
        description: action.description,
        outcomes: action.outcomes ?? {},
      });
      return;
    }

    mutation.mutate({ actionId: action.id });
  }

  function pickOutcome(outcomeKey: string) {
    if (!pendingChoice) return;
    const actionId = pendingChoice.id;
    mutation.mutate({ actionId, outcome: outcomeKey });
  }

  function dismissChoice() {
    setPendingChoice(null);
  }

  return {
    handleAction,
    pickOutcome,
    dismissChoice,
    pendingChoice,
    pendingActionId,
    isPending: mutation.isPending,
  };
}
