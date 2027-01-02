// SPDX-License-Identifier: MPL-2.0
import { AccentTone, DensityMode, ThemeMode, UiPreferences, ViewMode } from '../types';
import { rpc } from '../bridge';

const STORAGE_KEY = 'folio.ui.prefs.v5';
const PREVIOUS_KEY = 'folio.ui.prefs.v4';
const LEGACY_KEYS = ['folio.ui.prefs.v3', 'folio.ui.prefs.v2'];

const DEFAULT_PREFS: UiPreferences = {
  theme: 'system',
  accent: 'blue',
  density: 'comfortable',
  view: 'list',
  inspectorOpen: true,
  recentRoots: [],
};

function parseAccent(value: unknown): AccentTone {
  if (
    value === 'blue' ||
    value === 'ink' ||
    value === 'pine' ||
    value === 'vermilion' ||
    value === 'terracotta' ||
    value === 'crimson'
  ) {
    return value;
  }
  return 'ink';
}

export function loadPreferences(): UiPreferences {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    const raw = current ?? localStorage.getItem(PREVIOUS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const theme: ThemeMode =
        parsed.theme === 'dark' || parsed.theme === 'system' || parsed.theme === 'light' ? parsed.theme : 'light';
      const accent = !current && parsed.accent === 'blue' ? 'ink' : parseAccent(parsed.accent);
      const density: DensityMode = parsed.density === 'compact' ? 'compact' : 'comfortable';
      const view: ViewMode = parsed.view === 'cards' ? 'cards' : 'list';
      const inspectorOpen = typeof parsed.inspectorOpen === 'boolean' ? parsed.inspectorOpen : true;
      const recentRoots = Array.isArray(parsed.recentRoots)
        ? parsed.recentRoots.filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 6)
        : [];
      return { theme, accent, density, view, inspectorOpen, recentRoots };
    }

    for (const key of LEGACY_KEYS) {
      const legacyRaw = localStorage.getItem(key);
      if (!legacyRaw) continue;
      const legacy = JSON.parse(legacyRaw);
      return {
        ...DEFAULT_PREFS,
        theme: legacy.theme === 'dark' || legacy.theme === 'system' || legacy.theme === 'light' ? legacy.theme : 'light',
        density: legacy.density === 'compact' ? 'compact' : 'comfortable',
        view: legacy.view === 'cards' ? 'cards' : 'list',
        inspectorOpen: typeof legacy.inspectorOpen === 'boolean' ? legacy.inspectorOpen : true,
        recentRoots: Array.isArray(legacy.recentRoots)
          ? legacy.recentRoots.filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 6)
          : [],
      };
    }

    return { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(prefs: UiPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in restricted WebView profiles.
  }
}

export function resolveDarkTheme(theme: ThemeMode): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export function applyThemeToDocument(theme: ThemeMode, accent: AccentTone, density: DensityMode): boolean {
  const isDark = resolveDarkTheme(theme);
  const root = document.documentElement;
  root.dataset.theme = isDark ? 'dark' : 'light';
  root.dataset.accent = accent;
  root.dataset.density = density;
  rpc('theme', { value: isDark ? 'dark' : 'light' }).catch(() => {});
  return isDark;
}

export function pushRecentRoot(existing: string[], nextPath: string): string[] {
  const normalized = nextPath.trim();
  if (!normalized) return existing;
  const filtered = existing.filter((p) => p.toLowerCase() !== normalized.toLowerCase());
  return [normalized, ...filtered].slice(0, 6);
}

// A previous tour doesn't suppress the new welcome screen, but users who
// already saw either one shouldn't get another automatic walkthrough.
const WELCOME_KEY = 'folio.welcome.v1';
const LEGACY_TOUR_KEY = 'folio.first-run.v1';

export function needsWelcome(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) !== '1';
  } catch {
    return false;
  }
}

export function needsFirstGuide(): boolean {
  try {
    return needsWelcome() && localStorage.getItem(LEGACY_TOUR_KEY) !== '1';
  } catch {
    return false;
  }
}

export function finishWelcome() {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    // A restricted WebView profile can still use the entire app.
  }
}
