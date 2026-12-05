import { Transaction } from './types';

const DB_NAME = 'thekho_cloud_cache_db';
const DB_VERSION = 1;
const STORE_NAME = 'cache';
const TX_LEDGER_KEY = 'tx_ledger_v1';

export interface CachedTxLedger {
  transactions: Transaction[];
  lastCloudSyncIso: string | null;
  fullReconcileAt: number;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 1000);

    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        } catch (_) {}
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(req.result);
        } else {
          try {
            req.result.close();
          } catch (_) {}
        }
      };
      req.onerror = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(null);
        }
      };
      req.onblocked = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(null);
        }
      };
    } catch {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }
  });
}

export async function loadCachedTxLedger(): Promise<CachedTxLedger | null> {
  try {
    const db = await openCacheDb();
    if (!db) return null;

    return await new Promise<CachedTxLedger | null>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            db.close();
          } catch (_) {}
          resolve(null);
        }
      }, 1000);

      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(TX_LEDGER_KEY);

        getReq.onsuccess = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            const val = getReq.result as CachedTxLedger | undefined;
            try {
              db.close();
            } catch (_) {}
            if (val && Array.isArray(val.transactions)) {
              resolve(val);
            } else {
              resolve(null);
            }
          }
        };
        getReq.onerror = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            try {
              db.close();
            } catch (_) {}
            resolve(null);
          }
        };
      } catch {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          try {
            db.close();
          } catch (_) {}
          resolve(null);
        }
      }
    });
  } catch {
    return null;
  }
}

export async function saveCachedTxLedger(payload: CachedTxLedger): Promise<void> {
  try {
    const db = await openCacheDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(payload, TX_LEDGER_KEY);
        tx.oncomplete = () => {
          try {
            db.close();
          } catch (_) {}
          resolve();
        };
        tx.onerror = () => {
          try {
            db.close();
          } catch (_) {}
          resolve();
        };
      } catch {
        try {
          db.close();
        } catch (_) {}
        resolve();
      }
    });
  } catch (_) {}
}
