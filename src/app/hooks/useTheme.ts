import { useCallback, useEffect, useRef, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'picortex.theme';
const TRANSITION_CLASS = 'theme-transitioning';
const TRANSITION_MS = 300;

export function useTheme(): {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
} {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const isInitialMount = useRef(true);
  const cleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;

    if (!isInitialMount.current) {
      root.classList.add(TRANSITION_CLASS);
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
      cleanupTimerRef.current = window.setTimeout(() => {
        root.classList.remove(TRANSITION_CLASS);
        cleanupTimerRef.current = null;
      }, TRANSITION_MS);
    } else {
      isInitialMount.current = false;
    }

    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
    };
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return { theme, toggleTheme, setTheme };
}
