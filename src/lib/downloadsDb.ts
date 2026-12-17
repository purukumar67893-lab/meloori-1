import type { TrackItem } from '../types/music';

export interface DownloadedTrackRecord {
  id: string;
  track: TrackItem;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  downloadedAt: number;
}

interface StoredDownloadEntry extends DownloadedTrackRecord {
  blob: Blob;
}

const DB_NAME = 'meloori_downloads_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

// Fallback in-memory map if browser blocks IndexedDB (e.g., strict private mode)
const memoryFallback = new Map<string, StoredDownloadEntry>();
const activeBlobUrls = new Map<string, string>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDownloadsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export const downloadsDb = {
  async saveTrack(entry: StoredDownloadEntry): Promise<void> {
    if (entry.blob instanceof Blob && entry.blob.size > 0 && !activeBlobUrls.has(entry.id)) {
      try {
        activeBlobUrls.set(entry.id, URL.createObjectURL(entry.blob));
      } catch {
        // Ignore
      }
    }
    const db = await openDownloadsDb();
    if (!db) {
      memoryFallback.set(entry.id, entry);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to save offline track'));
      } catch (err) {
        reject(err);
      }
    });
  },

  getCachedPlaybackUrlSync(id: string): string | null {
    if (!id) return null;
    return activeBlobUrls.get(id) || null;
  },

  async preloadCachedUrls(): Promise<void> {
    const db = await openDownloadsDb();
    if (!db) {
      for (const entry of memoryFallback.values()) {
        if (!activeBlobUrls.has(entry.id) && entry.blob instanceof Blob && entry.blob.size > 0) {
          activeBlobUrls.set(entry.id, URL.createObjectURL(entry.blob));
        }
      }
      return;
    }

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const raw = Array.isArray(req.result) ? (req.result as StoredDownloadEntry[]) : [];
          for (const entry of raw) {
            if (entry?.id && entry.blob instanceof Blob && entry.blob.size > 0 && !activeBlobUrls.has(entry.id)) {
              try {
                activeBlobUrls.set(entry.id, URL.createObjectURL(entry.blob));
              } catch {
                // Ignore
              }
            }
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async listRecords(): Promise<DownloadedTrackRecord[]> {
    const db = await openDownloadsDb();
    if (!db) {
      return Array.from(memoryFallback.values())
        .map(({ blob: _blob, ...meta }) => meta)
        .sort((a, b) => b.downloadedAt - a.downloadedAt);
    }

    return new Promise<DownloadedTrackRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const raw = Array.isArray(req.result) ? (req.result as StoredDownloadEntry[]) : [];
          const list = raw
            .filter((item) => item && item.id && item.track && item.blob instanceof Blob && item.blob.size > 0)
            .map(({ blob: _blob, ...meta }) => meta)
            .sort((a, b) => b.downloadedAt - a.downloadedAt);
          resolve(list);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  },

  async getEntry(id: string): Promise<StoredDownloadEntry | null> {
    if (!id) return null;
    const db = await openDownloadsDb();
    if (!db) {
      return memoryFallback.get(id) || null;
    }

    return new Promise<StoredDownloadEntry | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => {
          const entry = req.result as StoredDownloadEntry | undefined;
          if (entry && entry.blob instanceof Blob && entry.blob.size > 0) {
            resolve(entry);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },

  async getOfflinePlaybackUrl(id: string): Promise<string | null> {
    const existing = activeBlobUrls.get(id);
    if (existing) return existing;
    const entry = await this.getEntry(id);
    if (!entry) return null;
    const url = URL.createObjectURL(entry.blob);
    activeBlobUrls.set(id, url);
    return url;
  },

  async removeTrack(id: string): Promise<void> {
    const existingUrl = activeBlobUrls.get(id);
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
      activeBlobUrls.delete(id);
    }
    memoryFallback.delete(id);

    const db = await openDownloadsDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async clearAll(): Promise<void> {
    for (const url of activeBlobUrls.values()) {
      URL.revokeObjectURL(url);
    }
    activeBlobUrls.clear();
    memoryFallback.clear();

    const db = await openDownloadsDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },
};
