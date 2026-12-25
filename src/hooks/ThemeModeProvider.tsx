import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ThemeModeContext, type Mode } from '@/hooks/useThemeMode';

function getInitialMode(): Mode {
  try {
    const stored = localStorage.getItem('theme-mode');
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Storage can be unavailable in hardened or private browser contexts.
  }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(getInitialMode);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', mode === 'dark');
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
    document.documentElement.style.setProperty('--app-surface', mode === 'dark' ? '#10161e' : '#ffffff');
    document.documentElement.style.setProperty('--app-border', mode === 'dark' ? '#30363d' : '#d0d7de');
    document.documentElement.style.setProperty('--app-text', mode === 'dark' ? '#e6edf3' : '#1f2328');
    document.documentElement.style.setProperty('--app-focus', mode === 'dark' ? '#818cf8' : '#4f46e5');
    const meta = document.getElementById('theme-color-meta') as HTMLMetaElement | null;
    if (meta) meta.content = mode === 'dark' ? '#0d1117' : '#f6f8fa';
    try {
      localStorage.setItem('theme-mode', mode);
    } catch {
      // The active theme still applies when storage is unavailable.
    }
  }, [mode]);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const value = useMemo(() => ({ mode, toggleMode }), [mode, toggleMode]);

  return <ThemeModeContext value={value}>{children}</ThemeModeContext>;
}
