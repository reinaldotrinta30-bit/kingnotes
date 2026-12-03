import { create } from 'zustand';
import { isSupabaseConfigured } from '@/infrastructure/persistence/supabase/supabaseClient';

export type CloudSyncStatus = 'local' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudUserInfo {
  id: string;
  email: string;
}

type ManualSyncFn = () => Promise<void>;
let registeredSyncRunner: ManualSyncFn | null = null;

export function registerManualSyncRunner(fn: ManualSyncFn | null) {
  registeredSyncRunner = fn;
}

interface SyncState {
  isConfigured: boolean;
  user: CloudUserInfo | null;
  status: CloudSyncStatus;
  lastSyncedAt: number | null;
  pendingCount: number;
  errorMessage: string | null;
  isAuthModalOpen: boolean;

  setAuthModalOpen: (open: boolean) => void;
  setUser: (user: CloudUserInfo | null) => void;
  setStatus: (status: CloudSyncStatus, errorMessage?: string | null) => void;
  setLastSyncedAt: (timestamp: number | null) => void;
  setPendingCount: (count: number) => void;
  triggerManualSync: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set) => ({
  isConfigured: isSupabaseConfigured(),
  user: null,
  status: isSupabaseConfigured() ? 'idle' : 'local',
  lastSyncedAt: null,
  pendingCount: 0,
  errorMessage: null,
  isAuthModalOpen: false,

  setAuthModalOpen: (isAuthModalOpen) => set({ isAuthModalOpen }),
  setUser: (user) =>
    set((s) => ({
      user,
      status: !s.isConfigured ? 'local' : user ? (s.status === 'local' ? 'idle' : s.status) : 'local',
      errorMessage: user ? s.errorMessage : null,
    })),
  setStatus: (status, errorMessage = null) => set({ status, errorMessage }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setPendingCount: (pendingCount) => set({ pendingCount }),
  triggerManualSync: async () => {
    if (!registeredSyncRunner) return;
    await registeredSyncRunner();
  },
}));