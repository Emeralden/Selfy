import { create } from "zustand";

export interface ScenarioChoice {
  label: string;
  slug: string;
  icon?: string;
  variant?: "primary" | "danger" | "muted";
}

export interface QueuedScenario {
  id?: string;
  event_id?: string;
  title?: string;
  text_base?: string;
  text?: string;
  icon?: string;
  choices?: ScenarioChoice[];
  blocking?: boolean;
  npc_id?: string | null;
}

interface PopupState {
  message: string | null;
  title: string;
  icon: string;
  choices: ScenarioChoice[];
  onChoice: ((slug: string) => void) | null;
  eventId: string | null;
  npcId: string | null;
  blocking: boolean;

  showPopup: (msg: string, title?: string, icon?: string) => void;
  showScenario: (
    title: string,
    msg: string,
    choices: ScenarioChoice[],
    onChoice: (slug: string) => void,
    icon?: string
  ) => void;

  queue: QueuedScenario[];
  enqueueScenarios: (scenarios: QueuedScenario[]) => void;
  resolveWithScenarios: (scenarios: QueuedScenario[]) => void;
  clearPopup: () => void;
}

function _toActive(sc: QueuedScenario) {
  return {
    title: sc.title || "Event",
    message: sc.text_base ?? sc.text ?? "",
    choices: sc.choices || [],
    icon: sc.icon || "auto_awesome",
    eventId: sc.event_id ?? sc.id ?? null,
    npcId: sc.npc_id ?? null,
    blocking: Boolean(sc.blocking),
    onChoice: null,
  };
}

export const usePopupStore = create<PopupState>((set, get) => ({
  message: null,
  title: "Popup",
  icon: "notifications",
  choices: [],
  onChoice: null,
  eventId: null,
  npcId: null,
  blocking: false,
  queue: [],

  showPopup: (msg, title = "Popup", icon = "notifications") => {
    if (!msg) return;
    set({
      message: msg,
      title,
      icon,
      choices: [],
      onChoice: null,
      eventId: null,
      npcId: null,
      blocking: false,
    });
  },

  showScenario: (title, msg, choices, onChoice, icon = "auto_awesome") =>
    set({
      message: msg,
      title,
      icon,
      choices,
      onChoice,
      eventId: null,
      npcId: null,
      blocking: false,
    }),

  enqueueScenarios: (scenarios) => {
    const valid = (scenarios || []).filter((s) => Boolean(s?.text_base || s?.text || s?.title));
    if (valid.length === 0) return;

    const current = get();
    if (!current.message) {
      const [first, ...rest] = valid;
      set({ ..._toActive(first), queue: rest });
    } else {
      // Avoid duplicating an identical active or already-queued blocking prompt on rehydration
      const queuedIds = new Set(current.queue.map((q) => q.event_id ?? q.id).filter(Boolean));
      const filtered = valid.filter((s) => {
        const sid = s.event_id ?? s.id;
        if (current.blocking && sid && sid === current.eventId) return false;
        if (sid && queuedIds.has(sid)) return false;
        return true;
      });
      if (filtered.length > 0) {
        set((state) => ({ queue: [...state.queue, ...filtered] }));
      }
    }
  },

  resolveWithScenarios: (scenarios) => {
    const valid = (scenarios || []).filter((s) => Boolean(s?.text_base || s?.text || s?.title));
    if (valid.length === 0) {
      get().clearPopup();
      return;
    }
    const [first, ...rest] = valid;
    set((state) => ({
      ..._toActive(first),
      queue: [...rest, ...state.queue],
    }));
  },

  clearPopup: () => {
    const state = get();
    if (state.queue.length > 0) {
      const [first, ...rest] = state.queue;
      set({ ..._toActive(first), queue: rest });
    } else {
      set({
        message: null,
        title: "Popup",
        icon: "notifications",
        choices: [],
        onChoice: null,
        eventId: null,
        npcId: null,
        blocking: false,
        queue: [],
      });
    }
  },
}));
