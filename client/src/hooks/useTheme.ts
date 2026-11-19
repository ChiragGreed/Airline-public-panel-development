import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const storageKey = 'calling-app-theme';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Theme selection remains usable when browser storage is unavailable.
  }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f7fb' : '#080e1a');
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // Storage restrictions must not prevent theme changes.
    }
  }, [theme]);
  return { theme, toggleTheme: () => setTheme((current) => current === 'dark' ? 'light' : 'dark') };
}
