import { useEffect, useState } from 'react';
import type { Medication, Settings, SymptomTag } from '@hay/shared';
import { api, exportUrl } from '../api/client';
import { useApp } from '../state/store';
import { deviceTimezone, getPosition, reverseLabel } from '../lib/geo';
import { disablePush, enablePush, pushSupported } from '../lib/push';
import { Button, Card, SectionTitle, Spinner } from '../ui/kit';

export default function SettingsPage() {
  const { me, settings, medications, tags, setSettings, refreshBootstrap } = useApp();

  if (!settings) return <Spinner label="Loading settings…" />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Settings</h1>

      <HomeLocationSection settings={settings} onSaved={setSettings} />
      <SleepWindowSection settings={settings} onSaved={setSettings} />
      <RemindersSection settings={settings} onSaved={setSettings} />
      <NasalSpraySection settings={settings} onSaved={setSettings} />
      <MedicationsSection medications={medications} onChanged={refreshBootstrap} />
      <SymptomTagsSection tags={tags} onChanged={refreshBootstrap} />

      <Card>
        <SectionTitle hint="Portable copies for your allergist or future analysis.">Data</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <a className="btn-ghost" href={exportUrl('csv')} download>
            ⬇ Export CSV
          </a>
          <a className="btn-ghost" href={exportUrl('json')} download>
            ⬇ Export JSON
          </a>
        </div>
      </Card>

      <Card>
        <SectionTitle>Account</SectionTitle>
        <div className="flex items-center justify-between">
          <div className="text-sm">
            <div className="text-muted">Signed in as</div>
            <div className="font-medium">{me?.username ?? '—'}</div>
          </div>
          <Button
            variant="ghost"
            onClick={async () => {
              await api.logout();
              window.location.reload();
            }}
          >
            Sign out
          </Button>
        </div>
      </Card>
    </div>
  );
}

// ── Home location ─────────────────────────────────────────────────────────────

function HomeLocationSection({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function redetect() {
    setBusy(true);
    setError(null);
    try {
      const pos = await getPosition();
      const label = await reverseLabel(pos.latitude, pos.longitude);
      const updated = await api.updateSettings({
        homeLatitude: pos.latitude,
        homeLongitude: pos.longitude,
        homeLabel: label,
      });
      onSaved(updated);
    } catch (e) {
      setError((e as Error).message || 'Could not detect location.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle hint="Fallback location when geolocation is unavailable.">🏠 Home location</SectionTitle>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">{settings.homeLabel ?? 'Not set'}</span>
        <Button variant="ghost" onClick={redetect} disabled={busy}>
          {busy ? 'Detecting…' : 'Re-detect'}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-uncontrolled">{error}</p>}
    </Card>
  );
}

// ── Sleep window ──────────────────────────────────────────────────────────────

function SleepWindowSection({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [start, setStart] = useState(settings.sleepStart);
  const [end, setEnd] = useState(settings.sleepEnd);

  useEffect(() => {
    setStart(settings.sleepStart);
    setEnd(settings.sleepEnd);
  }, [settings.sleepStart, settings.sleepEnd]);

  async function save(next: { sleepStart?: string; sleepEnd?: string }) {
    const updated = await api.updateSettings(next);
    onSaved(updated);
  }

  return (
    <Card>
      <SectionTitle hint="Overnight air is summarised over these local hours.">🌙 Sleep window</SectionTitle>
      <div className="flex items-center gap-3">
        <input
          type="time"
          className="input max-w-[140px]"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          onBlur={() => start !== settings.sleepStart && void save({ sleepStart: start })}
        />
        <span className="text-muted">to</span>
        <input
          type="time"
          className="input max-w-[140px]"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          onBlur={() => end !== settings.sleepEnd && void save({ sleepEnd: end })}
        />
      </div>
    </Card>
  );
}

// ── Reminders ─────────────────────────────────────────────────────────────────

function RemindersSection({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const { me } = useApp();
  const [times, setTimes] = useState<string[]>(settings.reminderTimes.length ? settings.reminderTimes : ['07:00']);
  const [midday, setMidday] = useState(settings.reminderMidday);
  const [tz, setTz] = useState(settings.reminderTimezone || deviceTimezone());
  const [pushOn, setPushOn] = useState(Boolean(me?.pushSubscribed));
  const [pushBusy, setPushBusy] = useState(false);
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent'>('idle');

  async function sendTest() {
    setTestState('sending');
    try {
      await api.testPush();
      setTestState('sent');
    } catch {
      setTestState('idle');
    }
  }

  useEffect(() => {
    setTimes(settings.reminderTimes.length ? settings.reminderTimes : ['07:00']);
    setMidday(settings.reminderMidday);
    setTz(settings.reminderTimezone || deviceTimezone());
  }, [settings.reminderTimes, settings.reminderMidday, settings.reminderTimezone]);

  async function persist(next: { reminderTimes?: string[]; reminderMidday?: boolean; reminderTimezone?: string }) {
    const updated = await api.updateSettings(next);
    onSaved(updated);
  }

  function updateTime(i: number, value: string) {
    setTimes((prev) => {
      const next = prev.map((t, idx) => (idx === i ? value : t));
      void persist({ reminderTimes: next });
      return next;
    });
  }

  function addTime() {
    setTimes((prev) => {
      const next = [...prev, '12:00'];
      void persist({ reminderTimes: next });
      return next;
    });
  }

  function removeTime(i: number) {
    setTimes((prev) => {
      const next = prev.filter((_, idx) => idx !== i);
      const safe = next.length ? next : ['07:00'];
      void persist({ reminderTimes: safe });
      return safe;
    });
  }

  async function togglePush() {
    setPushBusy(true);
    try {
      if (pushOn) {
        await disablePush();
        setPushOn(false);
      } else if (me?.vapidPublicKey) {
        setPushOn(await enablePush(me.vapidPublicKey));
      }
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle hint="A nudge only fires if today's entry is still missing.">⏰ Reminders</SectionTitle>

      <div className="space-y-2">
        {times.map((t, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="time"
              className="input max-w-[140px]"
              value={t}
              onChange={(e) => updateTime(i, e.target.value)}
            />
            {times.length > 1 && (
              <button className="text-faint hover:text-uncontrolled" onClick={() => removeTime(i)}>
                ✕
              </button>
            )}
          </div>
        ))}
        <button className="text-sm text-accent" onClick={addTime}>
          + add time
        </button>
      </div>

      <label className="mt-3 flex items-center justify-between text-sm">
        <span>Gentle midday nudge</span>
        <input
          type="checkbox"
          checked={midday}
          onChange={(e) => {
            setMidday(e.target.checked);
            void persist({ reminderMidday: e.target.checked });
          }}
        />
      </label>

      <div className="mt-3">
        <label className="field-label">Timezone</label>
        <input
          className="input mt-1"
          value={tz}
          onChange={(e) => setTz(e.target.value)}
          onBlur={() => tz !== settings.reminderTimezone && void persist({ reminderTimezone: tz })}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {pushSupported() && me?.vapidPublicKey ? (
          <>
            <Button variant="ghost" onClick={togglePush} disabled={pushBusy}>
              {pushBusy ? 'Working…' : pushOn ? 'Disable push notifications' : 'Enable push notifications'}
            </Button>
            {pushOn && (
              <Button variant="ghost" onClick={sendTest} disabled={testState === 'sending'}>
                {testState === 'sending' ? 'Sending…' : testState === 'sent' ? '✓ Sent' : 'Send test'}
              </Button>
            )}
          </>
        ) : (
          <p className="text-xs text-muted">Push unavailable on this device/browser.</p>
        )}
      </div>
    </Card>
  );
}

// ── Nasal spray ───────────────────────────────────────────────────────────────

function NasalSpraySection({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [name, setName] = useState(settings.nasalSprayName);

  useEffect(() => {
    setName(settings.nasalSprayName);
  }, [settings.nasalSprayName]);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === settings.nasalSprayName) return;
    const updated = await api.updateSettings({ nasalSprayName: trimmed });
    onSaved(updated);
  }

  return (
    <Card>
      <SectionTitle hint="Your doctor-prescribed spray (logged daily).">💧 Nasal spray</SectionTitle>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={save} />
    </Card>
  );
}

// ── Medications ───────────────────────────────────────────────────────────────

function MedicationsSection({
  medications,
  onChanged,
}: {
  medications: Medication[];
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [ingredient, setIngredient] = useState('');
  const [dose, setDose] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await api.upsertMedication({
        name: trimmed,
        activeIngredient: ingredient.trim() || null,
        defaultDose: dose.trim() || null,
      });
      setName('');
      setIngredient('');
      setDose('');
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(m: Medication) {
    await api.upsertMedication({ id: m.id, name: m.name, isActive: !m.isActive });
    await onChanged();
  }

  return (
    <Card>
      <SectionTitle hint="Antihistamine brands available in the quick-log button.">💊 Medications</SectionTitle>
      <ul className="space-y-1.5">
        {medications.map((m) => (
          <li key={m.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
            <span className={m.isActive ? '' : 'text-faint line-through'}>
              {m.name}
              {m.activeIngredient && <span className="text-muted"> · {m.activeIngredient}</span>}
              {m.defaultDose && <span className="text-faint"> · {m.defaultDose}</span>}
            </span>
            <button className="text-xs text-accent" onClick={() => toggleActive(m)}>
              {m.isActive ? 'Retire' : 'Restore'}
            </button>
          </li>
        ))}
        {medications.length === 0 && <li className="text-sm text-muted">No medications yet.</li>}
      </ul>

      <div className="mt-3 space-y-2">
        <input className="input" placeholder="Name (e.g. Telfast)" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="Active ingredient (optional)"
            value={ingredient}
            onChange={(e) => setIngredient(e.target.value)}
          />
          <input
            className="input max-w-[120px]"
            placeholder="Dose"
            value={dose}
            onChange={(e) => setDose(e.target.value)}
          />
        </div>
        <Button variant="ghost" onClick={add} disabled={busy || !name.trim()}>
          {busy ? 'Adding…' : '+ Add medication'}
        </Button>
      </div>
    </Card>
  );
}

// ── Symptom tags ──────────────────────────────────────────────────────────────

function SymptomTagsSection({ tags, onChanged }: { tags: SymptomTag[]; onChanged: () => Promise<void> }) {
  const [emoji, setEmoji] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    const l = label.trim();
    if (!l) return;
    setBusy(true);
    try {
      await api.upsertTag({ label: l, emoji: emoji.trim() || '🏷️' });
      setEmoji('');
      setLabel('');
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(t: SymptomTag) {
    await api.upsertTag({ id: t.id, label: t.label, emoji: t.emoji, isActive: !t.isActive });
    await onChanged();
  }

  return (
    <Card>
      <SectionTitle hint="Tap-to-toggle chips on the morning entry screen.">🏷️ Symptom tags</SectionTitle>
      <ul className="space-y-1.5">
        {tags.map((t) => (
          <li key={t.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
            <span className={t.isActive ? '' : 'text-faint line-through'}>
              {t.emoji} {t.label}
            </span>
            <button className="text-xs text-accent" onClick={() => toggleActive(t)}>
              {t.isActive ? 'Retire' : 'Restore'}
            </button>
          </li>
        ))}
        {tags.length === 0 && <li className="text-sm text-muted">No tags yet.</li>}
      </ul>

      <div className="mt-3 flex gap-2">
        <input
          className="input max-w-[72px] text-center"
          placeholder="🤧"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
        />
        <input className="input" placeholder="Label (e.g. Itchy throat)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Button variant="ghost" onClick={add} disabled={busy || !label.trim()}>
          {busy ? '…' : 'Add'}
        </Button>
      </div>
    </Card>
  );
}
