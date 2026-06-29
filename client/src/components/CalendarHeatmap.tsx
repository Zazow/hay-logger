import { useMemo, useState } from 'react';
import type { CalendarCell } from '@hay/shared';
import { CONTROL_BAND_LABEL, vasBand } from '@hay/shared';
import { formatLongDate, parseLocalDate, vasColor, vasTextColor } from '../lib/format';

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Layers {
  antihistamine: boolean;
  dust: boolean;
  spray: boolean;
  travel: boolean;
}

/** tan→brown underline whose saturation tracks dust load (fixed scale, ~0–200 µg/m³). */
function dustColor(dust: number | null): string | null {
  if (dust === null || Number.isNaN(dust) || dust <= 0) return null;
  const t = Math.max(0, Math.min(1, dust / 200));
  // pale tan (216,196,160) → saturated brown (120,72,30)
  const r = Math.round(216 + t * (120 - 216));
  const g = Math.round(196 + t * (72 - 196));
  const b = Math.round(160 + t * (30 - 160));
  return `rgb(${r}, ${g}, ${b})`;
}

interface Week {
  monthKey: string; // 'YYYY-MM' of the week's first day, for month grouping
  days: (CalendarCell | null)[]; // length 7, Sun..Sat, null = padding
}

/** Bucket cells into Sunday-anchored weeks, padding the leading/trailing gaps. */
function toWeeks(cells: CalendarCell[]): Week[] {
  if (cells.length === 0) return [];
  const sorted = [...cells].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((c) => [c.date, c]));

  const first = parseLocalDate(sorted[0]!.date);
  const last = parseLocalDate(sorted[sorted.length - 1]!.date);

  // Walk from the Sunday on/before the first day to the last day.
  const cursor = new Date(first);
  cursor.setDate(cursor.getDate() - cursor.getDay());

  const weeks: Week[] = [];
  while (cursor <= last) {
    const days: (CalendarCell | null)[] = [];
    let monthKey = '';
    for (let i = 0; i < 7; i++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${d}`;
      if (i === 0) monthKey = `${y}-${m}`;
      const cell = byDate.get(key) ?? null;
      // Only include in-range days; out-of-range gets null padding.
      if (cursor >= first && cursor <= last) {
        days.push(cell ?? { ...emptyCell(key) });
      } else {
        days.push(null);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push({ monthKey, days });
  }
  return weeks;
}

function emptyCell(date: string): CalendarCell {
  return {
    date,
    vas: null,
    band: null,
    nasalSprayTaken: null,
    antihistamineCount: 0,
    region: null,
    dust: null,
    pm2_5: null,
    logged: false,
  };
}

function LayerToggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-muted'}`}
    >
      {label}
    </button>
  );
}

function DayCell({
  cell,
  layers,
  selected,
  onSelect,
}: {
  cell: CalendarCell | null;
  layers: Layers;
  selected: boolean;
  onSelect: (c: CalendarCell) => void;
}) {
  if (!cell) return <div className="aspect-square" />;

  const fill = cell.logged ? vasColor(cell.vas) : '#efeae0';
  const dust = layers.dust ? dustColor(cell.dust) : null;
  const showRing = layers.spray && cell.nasalSprayTaken === true;
  const showTravel = layers.travel && cell.region === 'europe';
  const ah = cell.antihistamineCount;

  return (
    <button
      type="button"
      onClick={() => onSelect(cell)}
      className={`relative aspect-square w-full overflow-hidden rounded-md text-[9px] leading-none transition ${
        selected ? 'ring-2 ring-ink ring-offset-1 ring-offset-paper' : ''
      } ${showRing ? 'outline outline-2 -outline-offset-2 outline-accent' : ''}`}
      style={{ backgroundColor: fill, color: cell.logged ? vasTextColor(cell.vas) : '#a8a294' }}
      title={cell.logged ? `${formatLongDate(cell.date)} · VAS ${cell.vas}` : `${formatLongDate(cell.date)} · not logged`}
    >
      <span className="absolute left-1 top-1 tabular-nums opacity-80">{parseLocalDate(cell.date).getDate()}</span>

      {layers.antihistamine && ah > 0 && (
        <span className="absolute right-0.5 top-0.5 font-semibold leading-none">{ah > 1 ? ah : '•'}</span>
      )}

      {showTravel && <span className="absolute bottom-0.5 right-0.5 leading-none">✈</span>}

      {dust && <span className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: dust }} />}
    </button>
  );
}

/**
 * GitHub-style month-grouped calendar. Cell fill encodes VAS (the hero signal,
 * fixed 0–10 scale); secondary layers (antihistamine dot, dust underline,
 * spray ring, travel marker) are toggleable. Tapping a day opens a detail row.
 */
export function CalendarHeatmap({ cells }: { cells: CalendarCell[] }) {
  const [layers, setLayers] = useState<Layers>({ antihistamine: true, dust: true, spray: true, travel: true });
  const [selected, setSelected] = useState<CalendarCell | null>(null);

  const weeks = useMemo(() => toWeeks(cells), [cells]);

  function toggle(key: keyof Layers) {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  // Month labels above the week columns: show a label only when the month changes.
  const monthLabels = weeks.map((w, i) => {
    const prev = i > 0 ? weeks[i - 1]!.monthKey : null;
    if (w.monthKey === prev) return '';
    const parts = w.monthKey.split('-');
    const m = Number(parts[1]) - 1;
    return MONTH_NAMES[m] ?? '';
  });

  return (
    <div className="space-y-3">
      {/* Layer toggles */}
      <div className="flex flex-wrap gap-2">
        <LayerToggle on={layers.antihistamine} label="💊 Antihistamine" onClick={() => toggle('antihistamine')} />
        <LayerToggle on={layers.dust} label="🟫 Dust" onClick={() => toggle('dust')} />
        <LayerToggle on={layers.spray} label="⭕ Spray" onClick={() => toggle('spray')} />
        <LayerToggle on={layers.travel} label="✈ Travel" onClick={() => toggle('travel')} />
      </div>

      {/* Calendar grid: weekday column + scrollable weeks */}
      <div className="overflow-x-auto">
        <div className="flex gap-2">
          {/* Weekday labels */}
          <div className="flex flex-col">
            <div className="h-4" />
            <div className="grid grid-rows-7 gap-1">
              {WEEKDAY_LABELS.map((d, i) => (
                <div key={i} className="flex h-4 w-3 items-center justify-center text-[9px] text-faint">
                  {d}
                </div>
              ))}
            </div>
          </div>

          {/* Weeks as columns */}
          <div className="flex gap-1">
            {weeks.map((w, wi) => (
              <div key={wi} className="flex flex-col">
                <div className="h-4 text-[9px] text-faint">{monthLabels[wi]}</div>
                <div className="grid grid-rows-7 gap-1" style={{ width: 18 }}>
                  {w.days.map((cell, di) => (
                    <DayCell
                      key={di}
                      cell={cell}
                      layers={layers}
                      selected={Boolean(cell && selected && cell.date === selected.date && cell.logged)}
                      onSelect={setSelected}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Selected-day detail row */}
      {selected && (
        <div className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium">{formatLongDate(selected.date)}</span>
            <button className="text-faint hover:text-ink" onClick={() => setSelected(null)}>
              ✕
            </button>
          </div>
          {selected.logged ? (
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>
                VAS{' '}
                <span className="font-semibold text-ink tabular-nums">{selected.vas}</span>{' '}
                {selected.band ? `· ${CONTROL_BAND_LABEL[selected.band]}` : selected.vas !== null ? `· ${CONTROL_BAND_LABEL[vasBand(selected.vas)]}` : ''}
              </span>
              <span>Spray: {selected.nasalSprayTaken ? 'yes' : 'no'}</span>
              <span>Antihistamine: {selected.antihistamineCount}</span>
              {selected.dust !== null && <span>Dust: {Math.round(selected.dust)} µg/m³</span>}
            </div>
          ) : (
            <p className="mt-1 text-muted">Not logged.</p>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="flex">
            {[0, 2, 4, 6, 8, 10].map((v) => (
              <span key={v} className="h-3 w-3" style={{ backgroundColor: vasColor(v) }} />
            ))}
          </span>
          VAS 0 → 10
        </span>
        <span>• antihistamine</span>
        <span>underline = dust</span>
        <span>ring = spray</span>
        <span>✈ travel</span>
      </div>
    </div>
  );
}
