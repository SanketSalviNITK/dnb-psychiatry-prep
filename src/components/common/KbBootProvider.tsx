'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { KB_BUNDLE } from '@/content/kb/bundle';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';

interface KbBootContextValue {
  ready: boolean;
  kbVersion: number;
}

const defaultKbBootContext: KbBootContextValue = {
  ready: false,
  kbVersion: 0,
};

const KbBootContext = createContext<KbBootContextValue>(defaultKbBootContext);

export function KbBootProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<KbBootContextValue>(defaultKbBootContext);

  useEffect(() => {
    let active = true;
    hydrateKnowledgeBase(KB_BUNDLE)
      .then((result) => {
        if (!active) return;
        setState({ ready: true, kbVersion: result.kbVersion });
      })
      .catch(() => {
        // Avoid crashing UI if device storage is restricted.
      });

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(() => state, [state]);

  return (
    <KbBootContext.Provider value={value}>{children}</KbBootContext.Provider>
  );
}

export function useKbReady(): KbBootContextValue {
  return useContext(KbBootContext);
}
