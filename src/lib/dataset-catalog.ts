// Which catalog datasets the user has added to their map (stored locally,
// the datasets themselves live in the database).

const CATALOG_STORAGE_KEY = "gis-viewer-catalog-v2";

export function loadCatalogSelection(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function saveCatalogSelection(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage failures
  }
}
