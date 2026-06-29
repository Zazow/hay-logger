import { useEffect, useState } from 'react';
import type { AntihistamineEvent } from '@hay/shared';
import { api } from '../api/client';
import { useApp } from '../state/store';
import { Button, Modal } from '../ui/kit';
import { formatTime } from '../lib/format';

/**
 * Always-available quick log for antihistamines — a timestamped EVENT (not part
 * of the daily entry), defaulting to the most-recently-used brand and time=now.
 */
export function AntihistamineFab() {
  const { medications, mostRecentMedicationId, refreshBootstrap } = useApp();
  const active = medications.filter((m) => m.isActive);
  const [open, setOpen] = useState(false);
  const [brandId, setBrandId] = useState<number | null>(null);
  const [when, setWhen] = useState('');
  const [recent, setRecent] = useState<AntihistamineEvent[]>([]);
  const [busy, setBusy] = useState(false);

  function nowLocalInput(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function openModal() {
    setBrandId(mostRecentMedicationId ?? active[0]?.id ?? null);
    setWhen(nowLocalInput());
    setOpen(true);
    try {
      setRecent(await api.listAntihistamine());
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (mostRecentMedicationId && brandId === null) setBrandId(mostRecentMedicationId);
  }, [mostRecentMedicationId, brandId]);

  async function log() {
    if (!brandId) return;
    setBusy(true);
    try {
      const takenAt = when ? new Date(when).toISOString() : new Date().toISOString();
      await api.createAntihistamine({ medicationId: brandId, takenAt });
      await refreshBootstrap(); // updates most-recent brand
      setRecent(await api.listAntihistamine());
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  async function remove(id: number) {
    await api.deleteAntihistamine(id);
    setRecent((r) => r.filter((e) => e.id !== id));
  }

  return (
    <>
      <button
        onClick={openModal}
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5rem)' }}
        className="no-print fixed right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-3 text-sm font-medium leading-none text-paper shadow-soft active:scale-95"
      >
        <span className="text-base leading-none">＋</span>
        <span>Antihistamine</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Log an antihistamine">
        <div className="space-y-4">
          <div>
            <label className="field-label">Brand</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {active.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setBrandId(m.id)}
                  className={`chip ${brandId === m.id ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted'}`}
                >
                  💊 {m.name}
                </button>
              ))}
              {active.length === 0 && <p className="text-sm text-muted">Add a medication in Settings first.</p>}
            </div>
          </div>

          <div>
            <label className="field-label">Time</label>
            <input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>

          <Button className="w-full" disabled={!brandId || busy} onClick={log}>
            {busy ? 'Logging…' : 'Log it'}
          </Button>

          {recent.length > 0 && (
            <div>
              <p className="field-label mb-1">Recent</p>
              <ul className="max-h-40 space-y-1 overflow-auto text-sm">
                {recent.slice(0, 8).map((e) => (
                  <li key={e.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-1.5">
                    <span>
                      💊 {e.medicationName} ·{' '}
                      <span className="text-muted">
                        {new Date(e.takenAt).toLocaleDateString([], { day: '2-digit', month: 'short' })} {formatTime(e.takenAt)}
                      </span>
                    </span>
                    <button className="text-faint hover:text-uncontrolled" onClick={() => remove(e.id)}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
