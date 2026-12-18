import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'picortex.ui.font_scale';
export const MIN_FONT_SCALE = 0.85;
export const MAX_FONT_SCALE = 1.35;
export const FONT_SCALE_STEP = 0.05;

function clampScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, Number(value.toFixed(2))));
}

export function useFontScale(enabled = true) {
  const [fontScale, setRawFontScale] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? clampScale(Number(raw)) : 1;
    } catch {
      return 1;
    }
  });

  const setFontScale = useCallback((value: number) => {
    setRawFontScale(clampScale(value));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--picortex-font-scale', String(fontScale));
    try {
      localStorage.setItem(STORAGE_KEY, String(fontScale));
    } catch {
      // Ignore storage quota or restricted environment errors
    }
  }, [fontScale]);

  useEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.dataset.fontScaleActive = '1';
      root.style.fontSize = `calc(16px * var(--picortex-font-scale, 1))`;
    } else {
      root.dataset.fontScaleActive = '0';
      root.style.fontSize = '';
    }
  }, [enabled, fontScale]);

  const increaseFontScale = useCallback(
    () => setRawFontScale((prev) => clampScale(prev + FONT_SCALE_STEP)),
    [],
  );
  const decreaseFontScale = useCallback(
    () => setRawFontScale((prev) => clampScale(prev - FONT_SCALE_STEP)),
    [],
  );
  const resetFontScale = useCallback(() => setRawFontScale(1), []);

  return { fontScale, setFontScale, increaseFontScale, decreaseFontScale, resetFontScale };
}
