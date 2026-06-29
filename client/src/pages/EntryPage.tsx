import { useEffect, useRef, useState } from 'react';
import type { DailyEntry } from '@hay/shared';
import { api, ApiError } from '../api/client';
import { useApp } from '../state/store';
import { deviceTimezone, getPosition, reverseLabel, todayLocal } from '../lib/geo';
import { formatDate } from '../lib/format';
import { Button, Card, Spinner, Toggle, Modal } from '../ui/kit';
import { VasSlider } from '../components/VasSlider';
import { SymptomChips } from '../components/SymptomChips';
import { EnvContextCard } from '../components/EnvContextCard';
import { ReminderBanner } from '../components/ReminderBanner';

interface Loc {
  latitude: number;
  longitude: number;
  label: string;
  timezone: string;
}

export default function EntryPage() {
  const { tags, settings } = useApp();
  const date = todayLocal();

  const [loading, setLoading] = useState(true);
  const [vas, setVas] = useState(5);
  const [touched, setTouched] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [spray, setSpray] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [loc, setLoc] = useState<Loc | null>(null);
  const [locating, setLocating] = useState(true);
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<DailyEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  // Resolve location: prefer live geolocation, fall back to configured home.
  async function resolveLocation(prefer: 'auto' | 'home' = 'auto') {
    setLocating(true);
    const tz = deviceTimezone();
    if (prefer === 'home' && settings?.homeLatitude != null && settings?.homeLongitude != null) {
      setLoc({
        latitude: settings.homeLatitude,
        longitude: settings.homeLongitude,
        label: settings.homeLabel ?? 'Home',
        timezone: settings.reminderTimezone || tz,
      });
      setLocating(false);
      return;
    }
    try {
      const pos = await getPosition();
      const label = await reverseLabel(pos.latitude, pos.longitude);
      setLoc({ latitude: pos.latitude, longitude: pos.longitude, label, timezone: tz });
    } catch {
      if (settings?.homeLatitude != null && settings?.homeLongitude != null) {
        setLoc({
          latitude: settings.homeLatitude,
          longitude: settings.homeLongitude,
          label: settings.homeLabel ?? 'Home',
          timezone: settings.reminderTimezone || tz,
        });
      } else {
        setLoc(null);
      }
    } finally {
      setLocating(false);
    }
  }

  // Load any existing entry for today (so re-opening edits in place).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const existing = await api.getEntry(date);
        if (cancelled) return;
        setVas(existing.vas);
        setTouched(true);
        setSelected(new Set(existing.tagIds));
        setSpray(existing.nasalSprayTaken);
        setNote(existing.note ?? '');
        setShowNote(Boolean(existing.note));
        setLoc({
          latitude: existing.latitude,
          longitude: existing.longitude,
          label: existing.locationLabel || 'Saved location',
          timezone: existing.timezone,
        });
        setSaved(existing);
        setLocating(false);
      } catch (e) {
        if ((e as ApiError).status === 404) await resolveLocation('auto');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (pollRef.current) window.clearTimeout(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  function toggleTag(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Poll the entry until the environmental snapshot lands.
  function pollEnv(d: string, tries = 0) {
    if (pollRef.current) window.clearTimeout(pollRef.current);
    pollRef.current = window.setTimeout(async () => {
      pollRef.current = null;
      try {
        const e = await api.getEntry(d);
        setSaved(e);
        if (e.envStatus === 'pending' && tries < 8) pollEnv(d, tries + 1);
      } catch {
        /* ignore */
      }
    }, 1400);
  }

  async function save() {
    if (!loc || !touched || spray === null) return;
    setSaving(true);
    setError(null);
    try {
      const entry = await api.upsertEntry({
        date,
        vas,
        nasalSprayTaken: spray,
        note: note.trim() || null,
        tagIds: [...selected],
        latitude: loc.latitude,
        longitude: loc.longitude,
        locationLabel: loc.label,
        timezone: loc.timezone,
      });
      setSaved(entry);
      if (entry.envStatus === 'pending') pollEnv(date);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner label="Loading today…" />;

  const canSave = touched && spray !== null && Boolean(loc);

  return (
    <div className="space-y-4">
      <ReminderBanner />

      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{formatDate(date)}</h1>
          <button
            className="text-sm text-muted underline-offset-2 hover:underline"
            onClick={() => setShowLocPicker(true)}
          >
            📍 {locating ? 'Locating…' : loc?.label ?? 'Set location'} ✎
          </button>
        </div>
        {saved && <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">Saved</span>}
      </header>

      <Card>
        <p className="field-label mb-1">How bad is it right now?</p>
        <VasSlider
          value={vas}
          touched={touched}
          onChange={(v) => {
            setVas(v);
            setTouched(true);
          }}
        />
      </Card>

      <Card>
        <p className="field-label mb-3">Symptoms</p>
        <SymptomChips tags={tags} selected={selected} onToggle={toggleTag} />
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <p className="field-label">Did you take your nasal spray last night?</p>
        </div>
        <div className="mt-3">
          <Toggle checked={spray} onChange={setSpray} />
        </div>
      </Card>

      <Card>
        {showNote ? (
          <textarea
            className="input min-h-[80px]"
            placeholder="Anything notable? (ate out, AC off, visited a farm…)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        ) : (
          <button className="text-sm text-accent" onClick={() => setShowNote(true)}>
            + add note
          </button>
        )}
      </Card>

      {error && <p className="text-sm text-uncontrolled">{error}</p>}

      <Button className="w-full" disabled={!canSave || saving} onClick={save}>
        {saving ? 'Saving…' : saved ? 'Update today' : 'Save today'}
      </Button>
      {!loc && !locating && (
        <p className="text-center text-xs text-muted">
          Set a location to attach environmental data — tap 📍 above, or set a home location in Settings.
        </p>
      )}

      {saved && (
        <Card>
          <p className="field-label mb-3">This morning’s environment</p>
          <EnvContextCard entry={saved} />
        </Card>
      )}

      <LocationPicker
        open={showLocPicker}
        onClose={() => setShowLocPicker(false)}
        homeAvailable={settings?.homeLatitude != null}
        onUseCurrent={async () => {
          setShowLocPicker(false);
          await resolveLocation('auto');
        }}
        onUseHome={async () => {
          setShowLocPicker(false);
          await resolveLocation('home');
        }}
      />
    </div>
  );
}

function LocationPicker({
  open,
  onClose,
  onUseCurrent,
  onUseHome,
  homeAvailable,
}: {
  open: boolean;
  onClose: () => void;
  onUseCurrent: () => void;
  onUseHome: () => void;
  homeAvailable: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Set location">
      <div className="space-y-2">
        <Button variant="ghost" className="w-full justify-start" onClick={onUseCurrent}>
          📡 Use my current location
        </Button>
        <Button variant="ghost" className="w-full justify-start" onClick={onUseHome} disabled={!homeAvailable}>
          🏠 Use home location {homeAvailable ? '' : '(set in Settings)'}
        </Button>
      </div>
    </Modal>
  );
}
