import type { StoredUpload } from "./map-layers";

const legacyKey = "gis-viewer-uploads-v1";
const storeName = "uploads";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gis-viewer", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      tx.onabort = () => reject(tx.error);
      try {
        const result = action(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(result.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

export async function loadUploads(): Promise<StoredUpload[]> {
  const raw = localStorage.getItem(legacyKey);
  const legacy: StoredUpload[] = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(legacy)) throw new Error("Invalid local dataset list.");
  try {
    const uploads = await transaction(raw ? "readwrite" : "readonly", (store) => {
      for (const upload of legacy) store.put(upload);
      return store.getAll();
    });
    // Remove the old copy only after every record has committed.
    if (raw && localStorage.getItem(legacyKey) === raw) localStorage.removeItem(legacyKey);
    return uploads;
  } catch (error) {
    if (legacy.length && legacy.every((item) => item?.id && item.geojson)) return legacy;
    throw error;
  }
}

export function storeUpload(upload: StoredUpload) {
  return transaction("readwrite", (store) => store.put(upload));
}

export function deleteUpload(id: string) {
  return transaction("readwrite", (store) => store.delete(id));
}
