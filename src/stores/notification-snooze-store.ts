import { create } from 'zustand';

import { persistentStorage } from '@/lib/persistent-storage';
import { useAuthStore } from '@/stores/auth-store';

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
 * Snooze state for notifications.
 * Per-item snoozes are device-local (the backend has no per-notification snooze), persisted per
 * user and wiped on sign-out. The global snooze mirrors backend `preferences.snoozeUntil`.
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

export function getSnoozeStorageKey(userId: string): string {
  return `devflow.notification-snooze.${userId}`;
}

function parseStoredSnoozes(raw: string | null): Record<string, string> {
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' && parseIsoTimestampMs(entry[1]) !== null,
      ),
    );
  } catch {
    return {};
  }
}

/** User whose snoozes are in memory; every write below goes to this user's storage key. */
let ownerUserId: string | null = null;

async function loadSnoozesFor(userId: string): Promise<void> {
  const raw = await persistentStorage.getItem(getSnoozeStorageKey(userId)).catch(() => null);
  const stored = parseStoredSnoozes(raw);
  if (ownerUserId !== userId || Object.keys(stored).length === 0) {
    return;
  }
  // Snoozes made while the read was in flight win over the stored ones.
  useNotificationSnoozeStore.setState((state) => ({
    snoozedById: { ...stored, ...state.snoozedById },
  }));
  useNotificationSnoozeStore.getState().pruneExpired();
}

function switchOwner(nextUserId: string | null): void {
  if (nextUserId === ownerUserId) {
    return;
  }
  if (ownerUserId !== null) {
    // Still owned by the previous user, so this also removes their stored snoozes.
    useNotificationSnoozeStore.getState().clearAll();
  }
  ownerUserId = nextUserId;
  if (nextUserId !== null) {
    void loadSnoozesFor(nextUserId);
  }
}

useNotificationSnoozeStore.subscribe((state, prevState) => {
  if (ownerUserId === null || state.snoozedById === prevState.snoozedById) {
    return;
  }
  const key = getSnoozeStorageKey(ownerUserId);
  const write =
    Object.keys(state.snoozedById).length === 0
      ? persistentStorage.removeItem(key)
      : persistentStorage.setItem(key, JSON.stringify(state.snoozedById));
  // Best effort: a failed write only means the snooze does not survive a restart.
  void write.catch(() => {});
});

useAuthStore.subscribe((state) => switchOwner(state.user?.id ?? null));
switchOwner(useAuthStore.getState().user?.id ?? null);
