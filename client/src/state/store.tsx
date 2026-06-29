import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { BootstrapResponse, Medication, MeResponse, Settings, SymptomTag } from '@hay/shared';
import { api } from '../api/client';

interface AppState {
  loading: boolean;
  me: MeResponse | null;
  settings: Settings | null;
  medications: Medication[];
  tags: SymptomTag[];
  mostRecentMedicationId: number | null;
  authenticated: boolean;
  refreshAuth: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  setSettings: (s: Settings) => void;
  setMedications: (m: Medication[]) => void;
  setTags: (t: SymptomTag[]) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [boot, setBoot] = useState<BootstrapResponse | null>(null);

  const refreshAuth = useCallback(async () => {
    const m = await api.me();
    setMe(m);
    return;
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const b = await api.bootstrap();
    setBoot(b);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const m = await api.me();
        setMe(m);
        if (m.authenticated) {
          setBoot(await api.bootstrap());
        }
      } catch {
        setMe({ authenticated: false, vapidPublicKey: '', pushSubscribed: false });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const value = useMemo<AppState>(
    () => ({
      loading,
      me,
      settings: boot?.settings ?? null,
      medications: boot?.medications ?? [],
      tags: boot?.tags ?? [],
      mostRecentMedicationId: boot?.mostRecentMedicationId ?? null,
      authenticated: Boolean(me?.authenticated),
      refreshAuth,
      refreshBootstrap,
      setSettings: (s) => setBoot((b) => (b ? { ...b, settings: s } : b)),
      setMedications: (medications) => setBoot((b) => (b ? { ...b, medications } : b)),
      setTags: (tags) => setBoot((b) => (b ? { ...b, tags } : b)),
    }),
    [loading, me, boot, refreshAuth, refreshBootstrap],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used within AppStateProvider');
  return ctx;
}
