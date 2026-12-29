// Theme and app-update settings (design-spec §3.33, §3.35).

export type ThemeChoice = 'system' | 'dark' | 'light';

interface ThemeApi {
  read?: () => ThemeChoice;
  set?: (theme: ThemeChoice) => ThemeChoice | void;
}

function themeApi(): ThemeApi | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { sangriaTheme?: ThemeApi }).sangriaTheme;
}

function storedTheme(): ThemeChoice {
  if (typeof window === 'undefined') return 'system';
  try {
    const value = window.localStorage.getItem('sangria.theme');
    if (value === 'dark' || value === 'light') return value;
  } catch {
    // Storage can be unavailable in private modes.
  }
  return 'system';
}

export class SettingsStore {
  theme = $state<ThemeChoice>(storedTheme());
  updateAvailable = $state(false);

  setTheme(theme: ThemeChoice): void {
    this.theme = theme;
    try {
      if (theme === 'system') {
        window.localStorage.removeItem('sangria.theme');
      } else {
        window.localStorage.setItem('sangria.theme', theme);
      }
    } catch {
      // Keep the in-memory choice even if storage is unavailable.
    }
    const api = themeApi();
    if (api && typeof api.set === 'function') {
      api.set(theme);
      return;
    }
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (theme === 'system') root.removeAttribute('data-theme');
      else root.dataset.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'light' ? '#fbf5f3' : '#140b0f');
    }
  }

  dismissUpdate(): void {
    this.updateAvailable = false;
  }
}

export const settingsStore = new SettingsStore();
