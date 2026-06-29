import { useMemo, useState } from 'react';
import type { CalendarCell } from '@hay/shared';
import { CONTROL_BAND_LABEL, vasBand } from '@hay/shared';
import { formatLongDate, parseLocalDate, vasColor } from '../lib/format';

const CELL = 22; // px — fixed so weekday labels and day cells align exactly
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Sunday-anchored rows; label only Mon/Wed/Fri like GitHub to avoid clutter.
const ROW_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

const TRAVEL_COLOR = '#3b6db5';
const AH_COLOR = '#2b2a26';
const SPRAY_MISS_COLOR = '#e11d48'; // days the nightly spray was missed

interface Layers {
  antihistamine: boolean;
  dust: boolean;
  spray: boolean;
  travel: boolean;
}

/** tan→brown underline whose saturation tracks dust load (fixed scale, ~0–300 µg/m³). */
function dustColor(dust: number | null): string | null {
  if (dust === null || Number.isNaN(dust) || dust <= 0) return null;
  const t = Math.max(0, Math.min(1, dust / 300));
  const r = Math.round(214 + t * (120 - 214));
  const g = Math.round(190 + t * (66 - 190));
  const b = Math.round(150 + t * (24 - 150));
  return `rgb(${r}, ${g}, ${b})`;
}

interface Week {
  monthKey: string;
  days: (CalendarCell | null)[];
}

function emptyCell(date: string): CalendarCell {
  return { date, vas: null, band: null, nasalSprayTaken: null, antihistamineCount: 0, region: null, dust: null, pm2_5: null, logged: false };
}

function toWeeks(cells: CalendarCell[]): Week[] {
  if (cells.length === 0) return [];
  const sorted = [...cells].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((c) => [c.date, c]));
  const first = parseLocalDate(sorted[0]!.date);
  const last = parseLocalDate(sorted[sorted.length - 1]!.date);
  const cursor = new Date(first);
  cursor.setDate(cursor.getDate() - cursor.getDay());

  const weeks: Week[] = [];
  while (cursor <= last) {
    const days: (CalendarCell | null)[] = [];
    let monthKey = '';
    for (let i = 0; i < 7; i++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      if (i === 0) monthKey = key.slice(0, 7);
      const inRange = cursor >= first && cursor <= last;
      days.push(inRange ? byDate.get(key) ?? emptyCell(key) : null);
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push({ monthKey, days });
  }
  return weeks;
}

function LayerToggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip !px-3 !py-1.5 text-xs ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-muted'}`}
    >
      {label}
    </button>
  );
}

function DayCell({ cell, layers, selected, onSelect }: { cell: CalendarCell | null; layers: Layers; selected: boolean; onSelect: (c: CalendarCell) => void }) {
  if (!cell) return <div style={{ width: CELL, height: CELL }} />;

  const fill = cell.logged ? vasColor(cell.vas) : '#efeae0';
  const dust = layers.dust ? dustColor(cell.dust) : null;
  const showSprayMiss = layers.spray && cell.logged && cell.nasalSprayTaken === false;
  const showTravel = layers.travel && cell.region === 'europe';
  const showAh = layers.antihistamine && cell.antihistamineCount > 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(cell)}
      style={{ width: CELL, height: CELL, backgroundColor: fill }}
      className={`relative shrink-0 rounded-[5px] transition ${selected ? 'ring-2 ring-ink ring-offset-1 ring-offset-paper' : ''}`}
      title={cell.logged ? `${formatLongDate(cell.date)} · VAS ${cell.vas}` : `${formatLongDate(cell.date)} · not logged`}
    >
      {showSprayMiss && (
        <span className="absolute left-[3px] top-[3px] block rounded-full" style={{ width: 6, height: 6, background: SPRAY_MISS_COLOR }} />
      )}
      {showAh && (
        <span className="absolute right-[3px] top-[3px] block rounded-full" style={{ width: 6, height: 6, background: AH_COLOR }} />
      )}
      {showTravel && (
        <span className="absolute bottom-[3px] left-[3px] block rounded-full" style={{ width: 6, height: 6, background: TRAVEL_COLOR }} />
      )}
      {dust && <span className="absolute inset-x-[2px] bottom-[2px] rounded-full" style={{ height: 3, backgroundColor: dust }} />}
    </button>
  );
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block rounded-full align-middle" style={{ width: 8, height: 8, background: color }} />;
}

/**
 * Calendar heatmap: cell fill = VAS (hero, fixed 0–10 scale). Secondary layers
 * (antihistamine dot, dust underline, missed-spray dot, travel dot) are toggleable.
 * Tap a day for its detail. Scrolls horizontally on narrow screens.
 */
export function CalendarHeatmap({ cells }: { cells: CalendarCell[] }) {
  const [layers, setLayers] = useState<Layers>({ antihistamine: true, dust: true, spray: true, travel: true });
  const [selected, setSelected] = useState<CalendarCell | null>(null);
  const weeks = useMemo(() => toWeeks(cells), [cells]);

  const toggle = (key: keyof Layers) => setLayers((p) => ({ ...p, [key]: !p[key] }));

  const monthLabels = weeks.map((w, i) => {
    if (i > 0 && w.monthKey === weeks[i - 1]!.monthKey) return '';
    return MONTH_NAMES[Number(w.monthKey.split('-')[1]) - 1] ?? '';
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <LayerToggle on={layers.antihistamine} label="💊 Antihistamine" onClick={() => toggle('antihistamine')} />
        <LayerToggle on={layers.dust} label="🟫 Dust" onClick={() => toggle('dust')} />
        <LayerToggle on={layers.spray} label="🔴 Missed spray" onClick={() => toggle('spray')} />
        <LayerToggle on={layers.travel} label="✈️ Travel" onClick={() => toggle('travel')} />
      </div>

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex gap-1">
          {/* Weekday labels */}
          <div className="flex shrink-0 flex-col gap-1 pr-1">
            <div style={{ height: 14 }} />
            {ROW_LABELS.map((d, i) => (
              <div key={i} className="flex items-center justify-end text-[9px] text-faint" style={{ height: CELL, width: 20 }}>
                {d}
              </div>
            ))}
          </div>

          {/* Weeks as columns */}
          {weeks.map((w, wi) => (
            <div key={wi} className="flex shrink-0 flex-col gap-1">
              <div className="overflow-visible whitespace-nowrap text-[9px] text-faint" style={{ height: 14 }}>
                {monthLabels[wi]}
              </div>
              {w.days.map((cell, di) => (
                <DayCell key={di} cell={cell} layers={layers} selected={Boolean(cell && selected && cell.date === selected.date && cell.logged)} onSelect={setSelected} />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Selected-day detail */}
      {selected && (
        <div className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium">{formatLongDate(selected.date)}</span>
            <button className="text-faint hover:text-ink" onClick={() => setSelected(null)}>✕</button>
          </div>
          {selected.logged ? (
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>VAS <span className="font-semibold text-ink tabular-nums">{selected.vas}</span>{selected.vas !== null ? ` · ${CONTROL_BAND_LABEL[selected.band ?? vasBand(selected.vas)]}` : ''}</span>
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex overflow-hidden rounded">
            {[0, 2, 4, 6, 8, 10].map((v) => (
              <span key={v} style={{ width: 12, height: 12, backgroundColor: vasColor(v) }} />
            ))}
          </span>
          VAS 0→10
        </span>
        <span className="inline-flex items-center gap-1.5"><Swatch color={AH_COLOR} /> antihistamine</span>
        <span className="inline-flex items-center gap-1.5"><Swatch color={TRAVEL_COLOR} /> travel</span>
        <span className="inline-flex items-center gap-1.5"><Swatch color="#9c6b2e" /> dust</span>
        <span className="inline-flex items-center gap-1.5"><Swatch color={SPRAY_MISS_COLOR} /> missed spray</span>
      </div>
    </div>
  );
}
