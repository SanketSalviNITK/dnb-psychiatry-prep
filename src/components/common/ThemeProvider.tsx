'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { profileRepo } from '@/storage/repositories/profile.repo';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  preference: ThemePreference;
  toggleMode: () => void;
  setPreference: (next: ThemePreference) => void;
}

const defaultThemeContext: ThemeContextValue = {
  mode: 'light',
  preference: 'system',
  toggleMode: () => {},
  setPreference: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(defaultThemeContext);

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveMode(preference: ThemePreference, systemDark: boolean): ThemeMode {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemDark ? 'dark' : 'light';
}

function applyDocumentTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [systemDark, setSystemDark] = useState<boolean>(false);
  const userOverrodeRef = useRef(false);

  useEffect(() => {
    setSystemDark(readSystemDark());

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    let active = true;
    profileRepo
      .getProfile()
      .then((profile) => {
        if (!active || userOverrodeRef.current || !profile) return;
        setPreferenceState(profile.themePreference);
      })
      .catch(() => {
        // Keep calm daylight/system theme if storage is temporarily unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  const mode = useMemo(
    () => resolveMode(preference, systemDark),
    [preference, systemDark],
  );

  useEffect(() => {
    applyDocumentTheme(mode);
  }, [mode]);

  const setPreference = useCallback((next: ThemePreference) => {
    userOverrodeRef.current = true;
    setPreferenceState(next);
    applyDocumentTheme(resolveMode(next, readSystemDark()));

    // Persist only after onboarding has created a profile so first-visit gating stays intact.
    profileRepo
      .getProfile()
      .then((existing) => {
        if (!existing) return;
        return profileRepo.saveProfile({ themePreference: next });
      })
      .catch(() => {
        // Theme still stays applied for the active session.
      });
  }, []);

  const toggleMode = useCallback(() => {
    const nextMode: ThemeMode = mode === 'dark' ? 'light' : 'dark';
    setPreference(nextMode);
  }, [mode, setPreference]);

  const value = useMemo(
    () => ({ mode, preference, toggleMode, setPreference }),
    [mode, preference, toggleMode, setPreference],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
