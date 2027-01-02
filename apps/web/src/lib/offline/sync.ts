import { SyncRequest } from '@gestion/shared';
import { ApiError, loadStoredUser, syncApi } from '../api/client';
import { getMeta, META_LAST_SYNC, setMeta } from './db';
import { subscribeLocalChange } from './events';
import { applySyncResults, listOutbox, toOperation } from './repository';

export interface SyncState {
  online: boolean;
  syncing: boolean;
  lastSyncAt: string | null;
  pendingCount: number;
  conflictCount: number;
  error: string | null;
  ready: boolean;
}

export const INITIAL_SYNC_STATE: SyncState = {
  online: true,
  syncing: false,
  lastSyncAt: null,
  pendingCount: 0,
  conflictCount: 0,
  error: null,
  ready: false,
};

const SYNC_INTERVAL_MS = 20_000;
const BATCH_SIZE = 100;

/**
 * Moteur de synchronisation.
 *
 * Boucle : pousser les opérations en attente (par lots), appliquer les
 * résultats, tirer les changements du serveur. Relancé automatiquement au
 * retour de la connexion, après chaque mutation locale et toutes les 20 s.
 */
class SyncEngine {
  private state: SyncState = INITIAL_SYNC_STATE;
  private readonly listeners = new Set<() => void>();
  private started = false;
  private queued = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  init(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    this.setState({ online: window.navigator.onLine });

    window.addEventListener('online', () => {
      this.setState({ online: true });
      if (loadStoredUser()) void this.sync();
    });
    window.addEventListener('offline', () => {
      this.setState({ online: false });
    });
    subscribeLocalChange(() => {
      void this.refreshCounts();
    });
    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        const user = loadStoredUser();
        if (user) void this.sync();
      }
    }, SYNC_INTERVAL_MS);
    void this.refreshCounts();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SyncState => this.state;

  getServerSnapshot = (): SyncState => INITIAL_SYNC_STATE;

  private setState(patch: Partial<SyncState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  async refreshCounts(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const [ops, lastSyncAt] = await Promise.all([listOutbox(), getMeta(META_LAST_SYNC)]);
      this.setState({
        pendingCount: ops.filter((op) => op.status === 'pending').length,
        conflictCount: ops.filter((op) => op.status === 'conflict').length,
        lastSyncAt,
        ready: true,
      });
    } catch {
      // Base locale indisponible (navigation privée sans IndexedDB, etc.).
    }
  }

  async sync(options: { full?: boolean } = {}): Promise<void> {
    if (typeof window === 'undefined') return;
    // Pas de sync si hors ligne.
    if (!window.navigator.onLine) return;
    // Pas de sync si personne n'est connecté.
    if (!loadStoredUser()) return;
    if (this.state.syncing) {
      this.queued = true;
      return;
    }

    this.setState({ syncing: true, error: null });
    try {
      let full = options.full ?? false;
      for (let round = 0; round < 20; round++) {
        const pending = (await listOutbox()).filter((op) => op.status === 'pending');
        const batch = pending.slice(0, BATCH_SIZE);
        const since = full ? null : await getMeta(META_LAST_SYNC);
        const request: SyncRequest = { since, operations: batch.map(toOperation) };
        const response = await syncApi.push(request);
        await applySyncResults(response.results, response.changes);
        await setMeta(META_LAST_SYNC, response.changes.serverTime);
        full = false;
        if (batch.length < BATCH_SIZE) break;
      }
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'La synchronisation a échoué. Un nouvel essai est prévu.';
      this.setState({ error: message, online: window.navigator.onLine });
    } finally {
      await this.refreshCounts().catch(() => undefined);
      this.setState({ syncing: false });
      if (this.queued) {
        this.queued = false;
        void this.sync();
      }
    }
  }
}

export const syncEngine = new SyncEngine();

/** Déclenche une synchronisation sans bloquer l'appelant. */
export function scheduleSync(): void {
  void syncEngine.sync();
}
