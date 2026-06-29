import { useState } from 'react';
import { api } from '../api/client';
import { useApp } from '../state/store';
import { deviceTimezone, getPosition, reverseLabel } from '../lib/geo';
import { enablePush, pushSupported } from '../lib/push';
import { Button, Card } from '../ui/kit';

export default function OnboardingWizard() {
  const { me, refreshBootstrap } = useApp();
  const [home, setHome] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [sleepStart, setSleepStart] = useState('00:00');
  const [sleepEnd, setSleepEnd] = useState('08:00');
  const [sprayName, setSprayName] = useState('Nasal spray');
  const [reminder, setReminder] = useState('07:00');
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  async function detectHome() {
    setLocating(true);
    try {
      const pos = await getPosition();
      const label = await reverseLabel(pos.latitude, pos.longitude);
      setHome({ lat: pos.latitude, lon: pos.longitude, label });
    } catch {
      setHome(null);
    } finally {
      setLocating(false);
    }
  }

  async function turnOnPush() {
    if (!me?.vapidPublicKey) return;
    setPushBusy(true);
    try {
      setPushOn(await enablePush(me.vapidPublicKey));
    } finally {
      setPushBusy(false);
    }
  }

  async function finish() {
    setSaving(true);
    try {
      await api.updateSettings({
        homeLatitude: home?.lat ?? null,
        homeLongitude: home?.lon ?? null,
        homeLabel: home?.label ?? null,
        sleepStart,
        sleepEnd,
        nasalSprayName: sprayName,
        reminderTimes: [reminder],
        reminderTimezone: deviceTimezone(),
        onboardingComplete: true,
      });
      await refreshBootstrap();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-6 safe-top">
      <header className="text-center">
        <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-2xl">🌿</div>
        <h1 className="text-xl font-semibold">Welcome — let’s set up</h1>
        <p className="text-sm text-muted">A minute now, then logging takes seconds each morning.</p>
      </header>

      <Card>
        <p className="field-label">🏠 Home location</p>
        <p className="mb-3 text-sm text-muted">Used as a fallback when geolocation is unavailable.</p>
        <Button variant="ghost" onClick={detectHome} disabled={locating}>
          {locating ? 'Detecting…' : home ? `✓ ${home.label}` : 'Use my current location'}
        </Button>
      </Card>

      <Card>
        <p className="field-label">🌙 Sleep window</p>
        <p className="mb-3 text-sm text-muted">We summarise overnight air over these hours.</p>
        <div className="flex items-center gap-3">
          <input type="time" className="input" value={sleepStart} onChange={(e) => setSleepStart(e.target.value)} />
          <span className="text-muted">to</span>
          <input type="time" className="input" value={sleepEnd} onChange={(e) => setSleepEnd(e.target.value)} />
        </div>
      </Card>

      <Card>
        <p className="field-label">💧 Nasal spray name</p>
        <p className="mb-3 text-sm text-muted">Your doctor-prescribed spray (logged daily).</p>
        <input className="input" value={sprayName} onChange={(e) => setSprayName(e.target.value)} />
      </Card>

      <Card>
        <p className="field-label">⏰ Daily reminder</p>
        <div className="mt-2 flex items-center gap-3">
          <input type="time" className="input max-w-[140px]" value={reminder} onChange={(e) => setReminder(e.target.value)} />
          {pushSupported() && me?.vapidPublicKey ? (
            <Button variant="ghost" onClick={turnOnPush} disabled={pushBusy || pushOn}>
              {pushOn ? '✓ Notifications on' : pushBusy ? 'Enabling…' : 'Enable notifications'}
            </Button>
          ) : (
            <span className="text-xs text-muted">Push unavailable on this device/browser.</span>
          )}
        </div>
        <p className="mt-2 text-xs text-faint">
          Medications (Telfast, Darine) and symptom tags are pre-filled — tweak them anytime in Settings.
        </p>
      </Card>

      <Button className="w-full" onClick={finish} disabled={saving}>
        {saving ? 'Saving…' : 'Start logging'}
      </Button>
    </div>
  );
}
