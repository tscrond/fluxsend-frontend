import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ThemeModeContext, type Mode } from '@/hooks/useThemeMode';

function getInitialMode(): Mode {
  const stored = localStorage.getItem('theme-mode');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'dark';
}

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(getInitialMode);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', mode === 'dark');
    localStorage.setItem('theme-mode', mode);
  }, [mode]);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const value = useMemo(() => ({ mode, toggleMode }), [mode, toggleMode]);

  return <ThemeModeContext value={value}>{children}</ThemeModeContext>;
}
