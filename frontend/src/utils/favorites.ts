const FAVORITES_STORAGE_KEY = 'qrdiwa_favorite_items_v1';

export function loadFavoriteIds(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== 'string' || !entry.trim() || seen.has(entry)) continue;
      seen.add(entry);
      result.push(entry);
    }
    return result;
  } catch {
    return [];
  }
}

export function saveFavoriteIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim())));
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function toggleFavoriteId(ids: string[], itemId: string): string[] {
  if (!itemId.trim()) return ids;
  const exists = ids.includes(itemId);
  if (exists) {
    return ids.filter((id) => id !== itemId);
  }
  return Array.from(new Set([itemId, ...ids]));
}
