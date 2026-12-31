'use client';

import { useSyncExternalStore } from 'react';
import { INITIAL_SYNC_STATE, syncEngine, SyncState } from '../offline/sync';

export function useSyncState(): SyncState {
  return useSyncExternalStore(syncEngine.subscribe, syncEngine.getSnapshot, () => INITIAL_SYNC_STATE);
}
