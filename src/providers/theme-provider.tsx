'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { THEME_STORAGE_KEY } from '@/constants/app';
import {
  ACCENT_COLORS,
  REDUCED_MOTION_MODES,
  SETTINGS_STORAGE_KEYS,
  UI_DENSITIES,
  type AccentColorKey,
  type ReducedMotionMode,
  type UiDensityMode,
} from '@/constants/settings';

export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  accentColor: AccentColorKey;
  density: UiDensityMode;
  reducedMotion: ReducedMotionMode;
  setTheme: (theme: ThemeMode) => void;
  setAccentColor: (accent: AccentColorKey) => void;
  setDensity: (density: UiDensityMode) => void;
  setReducedMotion: (mode: ReducedMotionMode) => void;
  toggleTheme: () => void;
}

const THEME_EVENT = 'finflow:theme-change';
const ThemeContext = createContext<ThemeContextValue | null>(null);

function subscribeAppearance(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getThemeSnapshot(): ThemeMode {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'dark';
}

function getAccentSnapshot(): AccentColorKey {
  const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEYS.ACCENT) as AccentColorKey | null;
  return stored && ACCENT_COLORS.includes(stored) ? stored : 'sky';
}

function getDensitySnapshot(): UiDensityMode {
  const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEYS.DENSITY) as UiDensityMode | null;
  return stored && UI_DENSITIES.includes(stored) ? stored : 'comfortable';
}

function getReducedMotionSnapshot(): ReducedMotionMode {
  const stored = window.localStorage.getItem(
    SETTINGS_STORAGE_KEYS.REDUCED_MOTION,
  ) as ReducedMotionMode | null;
  return stored && REDUCED_MOTION_MODES.includes(stored) ? stored : 'system';
}

function subscribeSystemTheme(callback: () => void): () => void {
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getSystemThemeSnapshot(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Dark-first appearance provider synchronizing theme mode, accent color palette,
 * UI density, and reduced-motion preference onto `<html>` dataset and classes.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeAppearance,
    getThemeSnapshot,
    (): ThemeMode => 'dark',
  );
  const accentColor = useSyncExternalStore<AccentColorKey>(
    subscribeAppearance,
    getAccentSnapshot,
    (): AccentColorKey => 'sky',
  );
  const density = useSyncExternalStore<UiDensityMode>(
    subscribeAppearance,
    getDensitySnapshot,
    (): UiDensityMode => 'comfortable',
  );
  const reducedMotion = useSyncExternalStore<ReducedMotionMode>(
    subscribeAppearance,
    getReducedMotionSnapshot,
    (): ReducedMotionMode => 'system',
  );
  const systemTheme = useSyncExternalStore<ResolvedTheme>(
    subscribeSystemTheme,
    getSystemThemeSnapshot,
    (): ResolvedTheme => 'dark',
  );

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;
    root.dataset.accent = accentColor;
    root.dataset.density = density;
    root.dataset.reducedMotion = reducedMotion;
  }, [resolvedTheme, accentColor, density, reducedMotion]);

  const setTheme = useCallback((next: ThemeMode) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const setAccentColor = useCallback((next: AccentColorKey) => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEYS.ACCENT, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const setDensity = useCallback((next: UiDensityMode) => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEYS.DENSITY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const setReducedMotion = useCallback((next: ReducedMotionMode) => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEYS.REDUCED_MOTION, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      accentColor,
      density,
      reducedMotion,
      setTheme,
      setAccentColor,
      setDensity,
      setReducedMotion,
      toggleTheme,
    }),
    [
      theme,
      resolvedTheme,
      accentColor,
      density,
      reducedMotion,
      setTheme,
      setAccentColor,
      setDensity,
      setReducedMotion,
      toggleTheme,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
