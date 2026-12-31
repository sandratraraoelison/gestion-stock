import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { CustomerDto, ProductDto } from '@gestion/shared';
import { LocalSale, OutboxRecord } from './overlay';

interface DukaDB extends DBSchema {
  products: { key: string; value: ProductDto };
  customers: { key: string; value: CustomerDto };
  sales: { key: string; value: LocalSale };
  outbox: { key: string; value: OutboxRecord; indexes: { 'by-status': string } };
  meta: { key: string; value: { key: string; value: string } };
}

export const DB_NAME = 'duka';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<DukaDB>> | null = null;

/** Base locale (IndexedDB) : source de vérité de l'interface, en ligne comme hors ligne. */
export function getDb(): Promise<IDBPDatabase<DukaDB>> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('IndexedDB indisponible côté serveur.'));
  }
  if (!dbPromise) {
    dbPromise = openDB<DukaDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('products', { keyPath: 'id' });
        db.createObjectStore('customers', { keyPath: 'id' });
        db.createObjectStore('sales', { keyPath: 'id' });
        const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
        outbox.createIndex('by-status', 'status');
        db.createObjectStore('meta', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

const ALL_STORES = ['products', 'customers', 'sales', 'outbox', 'meta'] as const;

/** Efface toutes les données locales (déconnexion, changement de compte). */
export async function resetLocalDatabase(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(ALL_STORES, 'readwrite');
  await Promise.all(ALL_STORES.map((store) => tx.objectStore(store).clear()));
  await tx.done;
}

export const META_LAST_SYNC = 'lastSyncAt';

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const record = await db.get('meta', key);
  return record?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key, value });
}
