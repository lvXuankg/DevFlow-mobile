import { create } from 'zustand';

interface OfflineUiState {
  isOutboxSheetOpen: boolean;
  openOutboxSheet: () => void;
  closeOutboxSheet: () => void;
}

/** Ephemeral UI state for the global `MOD-44` outbox sheet host (never persisted). */
export const useOfflineUiStore = create<OfflineUiState>((set) => ({
  isOutboxSheetOpen: false,
  openOutboxSheet: () => set({ isOutboxSheetOpen: true }),
  closeOutboxSheet: () => set({ isOutboxSheetOpen: false }),
}));
