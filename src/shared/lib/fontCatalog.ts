export type FontOptionId =
  'inter' | 'plus-jakarta-sans' | 'ibm-plex-sans' | 'lora' | 'source-serif-4' | 'jetbrains-mono';

export interface FontOption {
  id: FontOptionId;
  label: string;
  tagline: string;
  cssFamily: string;
  googleSpec: string;
}

export const DEFAULT_FONT_ID: FontOptionId = 'inter';
export const FONT_STORAGE_KEY = 'picortex.fontFamily';

export const GOOGLE_FONT_OPTIONS: readonly FontOption[] = [
  {
    id: 'inter',
    label: 'Inter',
    tagline: 'Clean UI & notes',
    cssFamily: '"Inter", system-ui, -apple-system, sans-serif',
    googleSpec: 'Inter:wght@400;500;600;700',
  },
  {
    id: 'plus-jakarta-sans',
    label: 'Plus Jakarta Sans',
    tagline: 'Crisp sans UI',
    cssFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    googleSpec: 'Plus+Jakarta+Sans:wght@400;500;600;700',
  },
  {
    id: 'ibm-plex-sans',
    label: 'IBM Plex Sans',
    tagline: 'Technical sans',
    cssFamily: '"IBM Plex Sans", system-ui, -apple-system, sans-serif',
    googleSpec: 'IBM+Plex+Sans:wght@400;500;600;700',
  },
  {
    id: 'lora',
    label: 'Lora',
    tagline: 'Editorial serif',
    cssFamily: '"Lora", Georgia, serif',
    googleSpec: 'Lora:wght@400;500;600;700',
  },
  {
    id: 'source-serif-4',
    label: 'Source Serif 4',
    tagline: 'Classic reading',
    cssFamily: '"Source Serif 4", Georgia, serif',
    googleSpec: 'Source+Serif+4:wght@400;500;600;700',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    tagline: 'Code & mono',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    googleSpec: 'JetBrains+Mono:wght@400;500;600;700',
  },
] as const;

export function getFontOption(id: string | null | undefined): FontOption {
  return GOOGLE_FONT_OPTIONS.find((option) => option.id === id) ?? GOOGLE_FONT_OPTIONS[0];
}

export function loadSavedFontId(): FontOptionId {
  try {
    const raw = localStorage.getItem(FONT_STORAGE_KEY);
    return getFontOption(raw).id;
  } catch {
    return DEFAULT_FONT_ID;
  }
}

export function saveFontId(id: FontOptionId): void {
  try {
    localStorage.setItem(FONT_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function ensureGoogleFontLoaded(option: FontOption): void {
  const linkId = `picortex-gfont-${option.id}`;
  if (document.getElementById(linkId)) return;

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${option.googleSpec}&display=swap`;
  document.head.appendChild(link);
}

export function applyFontFamily(id: FontOptionId): void {
  const option = getFontOption(id);
  ensureGoogleFontLoaded(option);
  document.documentElement.style.setProperty('--picortex-font-family', option.cssFamily);
}
