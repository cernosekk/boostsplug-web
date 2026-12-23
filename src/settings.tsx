import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Settings } from './types';

interface SettingsValue {
  settings: Settings | null;
  apply: (next: Settings) => void;
  reload: () => Promise<void>;
}

const SettingsContext = createContext<SettingsValue>({
  settings: null,
  apply: () => undefined,
  reload: async () => undefined,
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);

  const apply = useCallback((next: Settings) => setSettings(next), []);

  const reload = useCallback(async () => {
    try {
      const data = await api.settings();
      setSettings(data);
    } catch {
      // Keep whatever we had; the Settings page shows its own retry state.
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<SettingsValue>(() => ({ settings, apply, reload }), [settings, apply, reload]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  return useContext(SettingsContext);
}
