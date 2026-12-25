import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COMFORT_STORAGE_KEY,
  THEME_STORAGE_KEY,
  loadComfortMode,
  loadThemePreference,
  resolveTheme,
  saveComfortMode,
  saveThemePreference,
} from './theme';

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

describe('theme utils', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves explicit light/dark preferences and falls back to system preference', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('loads and saves theme preference safely', () => {
    expect(loadThemePreference()).toBe('system');
    saveThemePreference('dark');
    expect(loadThemePreference()).toBe('dark');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid');
    expect(loadThemePreference()).toBe('system');
  });

  it('loads and saves comfort mode preference safely', () => {
    expect(loadComfortMode()).toBe(false);
    saveComfortMode(true);
    expect(loadComfortMode()).toBe(true);
    saveComfortMode(false);
    expect(loadComfortMode()).toBe(false);
    window.localStorage.setItem(COMFORT_STORAGE_KEY, 'invalid');
    expect(loadComfortMode()).toBe(false);
  });
});
