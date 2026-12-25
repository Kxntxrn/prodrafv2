export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'qrdiwa_theme_v1';
export const COMFORT_STORAGE_KEY = 'qrdiwa_comfort_v1';

export function loadComfortMode(): boolean {
  try {
    return window.localStorage.getItem(COMFORT_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveComfortMode(enabled: boolean): void {
  try {
    window.localStorage.setItem(COMFORT_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function applyComfortModeToDocument(enabled: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.comfort = enabled ? 'on' : 'off';
  }
}

export function loadThemePreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(pref: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function resolveTheme(pref: ThemePreference, systemPrefersDark: boolean): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  return systemPrefersDark ? 'dark' : 'light';
}

export function applyThemeToDocument(pref: ThemePreference): 'light' | 'dark' {
  const systemPrefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(pref, systemPrefersDark);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = resolved === 'dark' ? '#0f0f11' : '#f5f5f7';
    }
  }
  return resolved;
}
