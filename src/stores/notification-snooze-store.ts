import { create } from 'zustand';

function parseIsoTimestampMs(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string' || iso.trim().length === 0) {
    return null;
  }
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface NotificationSnoozeState {
  snoozedById: Record<string, string>;
  globalSnoozeUntil: string | null;
  snoozeItem: (id: string, untilIso: string) => void;
  clearItemSnooze: (id: string) => void;
  setGlobalSnoozeUntil: (untilIso: string | null) => void;
  isItemSnoozed: (id: string, nowMs?: number) => boolean;
  isGlobalSnoozed: (nowMs?: number) => boolean;
  pruneExpired: (nowMs?: number) => void;
  clearAll: () => void;
}

/**
 * In-memory snooze state for notifications.
 * Hydrated from backend `preferences.snoozeUntil` when fetched and cleared on sign-out.
 */
export const useNotificationSnoozeStore = create<NotificationSnoozeState>((set, get) => ({
  snoozedById: {},
  globalSnoozeUntil: null,

  snoozeItem(id, untilIso) {
    const trimmedId = id.trim();
    if (trimmedId.length === 0 || parseIsoTimestampMs(untilIso) === null) {
      return;
    }
    set((state) => ({
      snoozedById: {
        ...state.snoozedById,
        [trimmedId]: untilIso,
      },
    }));
  },

  clearItemSnooze(id) {
    set((state) => {
      if (!Object.prototype.hasOwnProperty.call(state.snoozedById, id)) {
        return state;
      }
      const next = { ...state.snoozedById };
      delete next[id];
      return { snoozedById: next };
    });
  },

  setGlobalSnoozeUntil(untilIso) {
    if (untilIso === null || parseIsoTimestampMs(untilIso) === null) {
      set({ globalSnoozeUntil: null });
      return;
    }
    set({ globalSnoozeUntil: untilIso });
  },

  isGlobalSnoozed(nowMs = Date.now()) {
    const globalMs = parseIsoTimestampMs(get().globalSnoozeUntil);
    return globalMs !== null && globalMs > nowMs;
  },

  isItemSnoozed(id, nowMs = Date.now()) {
    const { globalSnoozeUntil, snoozedById } = get();
    const globalMs = parseIsoTimestampMs(globalSnoozeUntil);
    if (globalMs !== null && globalMs > nowMs) {
      return true;
    }
    const itemMs = parseIsoTimestampMs(snoozedById[id]);
    return itemMs !== null && itemMs > nowMs;
  },

  pruneExpired(nowMs = Date.now()) {
    const { snoozedById, globalSnoozeUntil } = get();
    let changed = false;

    const nextById: Record<string, string> = {};
    for (const [id, untilIso] of Object.entries(snoozedById)) {
      const parsedMs = parseIsoTimestampMs(untilIso);
      if (parsedMs !== null && parsedMs > nowMs) {
        nextById[id] = untilIso;
      } else {
        changed = true;
      }
    }

    const globalMs = parseIsoTimestampMs(globalSnoozeUntil);
    const nextGlobal =
      globalMs !== null && globalMs > nowMs ? globalSnoozeUntil : null;
    if (nextGlobal !== globalSnoozeUntil) {
      changed = true;
    }

    if (changed) {
      set({
        snoozedById: nextById,
        globalSnoozeUntil: nextGlobal,
      });
    }
  },

  clearAll() {
    set({ snoozedById: {}, globalSnoozeUntil: null });
  },
}));
