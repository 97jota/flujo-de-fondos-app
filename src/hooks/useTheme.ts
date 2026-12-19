import { useCallback, useEffect, useState } from 'react';

export type AppTheme = 'light' | 'dark' | 'amoled' | 'gray';

export const THEME_STORAGE_KEY = 'mff_theme_v1';

export const THEME_META_COLORS: Record<AppTheme, string> = {
  light: '#f4f6f9',
  dark: '#0b0e14',
  amoled: '#000000',
  gray: '#23272e',
};

const VALID_THEMES: ReadonlySet<string> = new Set<AppTheme>([
  'light',
  'dark',
  'amoled',
  'gray',
]);

export function readStoredTheme(): AppTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && VALID_THEMES.has(raw)) {
      return raw as AppTheme;
    }
  } catch {
    // Ignore storage errors (e.g. private browsing).
  }
  return 'dark';
}

export function applyThemeToDocument(theme: AppTheme): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', theme !== 'light');

  const metaThemeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', THEME_META_COLORS[theme]);
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<AppTheme>(readStoredTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }, [theme]);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    setThemeState(nextTheme);
  }, []);

  return { theme, setTheme };
}
