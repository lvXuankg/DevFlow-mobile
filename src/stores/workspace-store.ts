import { create } from 'zustand';

export interface WorkspaceStoreState {
  activeWorkspaceId: string | null;
  activeBoardId: string | null;
  setActiveWorkspace: (workspaceId: string | null) => void;
  setActiveBoard: (boardId: string | null) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  activeWorkspaceId: null,
  activeBoardId: null,
} as const;

export const useWorkspaceStore = create<WorkspaceStoreState>((set) => ({
  ...INITIAL_STATE,

  setActiveWorkspace: (workspaceId) =>
    set((state) => ({
      activeWorkspaceId: workspaceId,
      activeBoardId: state.activeWorkspaceId === workspaceId ? state.activeBoardId : null,
    })),

  setActiveBoard: (boardId) =>
    set({
      activeBoardId: boardId,
    }),

  reset: () => set({ ...INITIAL_STATE }),
}));
