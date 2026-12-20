import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFavoriteIds, saveFavoriteIds, toggleFavoriteId } from './favorites';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('favorites utils', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('adds, preserves order, deduplicates, and removes favorite ids', () => {
    expect(toggleFavoriteId([], 'a')).toEqual(['a']);
    expect(toggleFavoriteId(['a'], 'b')).toEqual(['b', 'a']);
    expect(toggleFavoriteId(['b', 'a'], 'a')).toEqual(['b']);
    expect(toggleFavoriteId(['a', 'b'], '   ')).toEqual(['a', 'b']);
  });

  it('persists and loads sanitized unique favorite ids from localStorage', () => {
    saveFavoriteIds(['item-1', 'item-2', 'item-1', '']);
    expect(loadFavoriteIds()).toEqual(['item-1', 'item-2']);
  });

  it('falls back safely when localStorage contains malformed JSON', () => {
    window.localStorage.setItem('qrdiwa_favorite_items_v1', '{not-json');
    expect(loadFavoriteIds()).toEqual([]);
  });
});
