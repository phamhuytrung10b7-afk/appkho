const DB_NAME = 'thekho_kv_cache_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export interface IdbKvEntry {
  key: string;
  data: any;
  timestamp: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openKvDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        dbPromise = null;
        resolve(null);
      }
    }, 1500);

    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        } catch (_) {}
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          const db = req.result;
          db.onversionchange = () => {
            try {
              db.close();
            } catch (_) {}
            dbPromise = null;
          };
          resolve(db);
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
          dbPromise = null;
          resolve(null);
        }
      };
      req.onblocked = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          dbPromise = null;
          resolve(null);
        }
      };
    } catch {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        dbPromise = null;
        resolve(null);
      }
    }
  });

  return dbPromise;
}

export async function loadAllIdbKvEntries(): Promise<IdbKvEntry[]> {
  try {
    const db = await openKvDb();
    if (!db) return [];

    return await new Promise<IdbKvEntry[]>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve([]);
        }
      }, 2000);

      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            const rows = Array.isArray(req.result) ? req.result : [];
            resolve(rows.filter((r) => r && typeof r.key === 'string'));
          }
        };
        req.onerror = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve([]);
          }
        };
      } catch {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve([]);
        }
      }
    });
  } catch {
    return [];
  }
}

export async function saveIdbKvEntry(key: string, data: any, timestamp: string): Promise<void> {
  try {
    const db = await openKvDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put({ key, data, timestamp });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch (_) {}
}

export async function deleteIdbKvEntry(key: string): Promise<void> {
  try {
    const db = await openKvDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch (_) {}
}
