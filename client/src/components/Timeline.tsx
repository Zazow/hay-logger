import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as Plot from '@observablehq/plot';
import type { EnvField, TimelinePoint } from '@hay/shared';
import { ENV_FIELD_META } from '@hay/shared';
import { BAND_COLOR, parseLocalDate } from '../lib/format';

/** Preferred default env panels, in priority order, if present in the data. */
const PREFERRED: EnvField[] = ['dust', 'pm2_5', 'us_aqi', 'grass_pollen'];

interface Row {
  date: Date;
  vas: number | null;
  vasSmoothed: number | null;
  med: boolean;
}

function useContainerWidth(): [RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 640);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/**
 * Time-aligned stacked small multiples sharing one x-axis (date). Never a
 * dual-axis chart: VAS sits on top with its control bands, each chosen env
 * field gets its own slim aligned panel below, and a thin medication track
 * marks treated days.
 */
export function Timeline({ points, envFields }: { points: TimelinePoint[]; envFields: EnvField[] }) {
  const [containerRef, width] = useContainerWidth();
  const plotRef = useRef<HTMLDivElement>(null);

  // Default selection: the preferred fields that are actually available (2–4).
  const defaultSelected = useMemo(() => {
    const avail = PREFERRED.filter((f) => envFields.includes(f));
    return avail.length > 0 ? avail.slice(0, 4) : envFields.slice(0, 3);
  }, [envFields]);

  const [selected, setSelected] = useState<EnvField[]>(defaultSelected);

  // Keep selection in sync when the available fields change (new range).
  useEffect(() => {
    setSelected(defaultSelected);
  }, [defaultSelected]);

  const rows = useMemo<Row[]>(
    () =>
      points.map((p) => ({
        date: parseLocalDate(p.date),
        vas: p.vas,
        vasSmoothed: p.vasSmoothed,
        med: p.antihistamineCount > 0 || p.nasalSprayTaken === true,
      })),
    [points],
  );

  useEffect(() => {
    const host = plotRef.current;
    if (!host) return;
    host.replaceChildren();
    if (rows.length === 0) return;

    const w = Math.max(280, width);
    const dates = rows.map((r) => r.date);
    const xDomain: [Date, Date] = [dates[0]!, dates[dates.length - 1]!];
    const charts: (SVGSVGElement | HTMLElement)[] = [];

    // ── VAS panel with control bands ────────────────────────────────────────
    const bands = [
      { y1: 0, y2: 2, fill: BAND_COLOR.well },
      { y1: 2, y2: 5, fill: BAND_COLOR.partly },
      { y1: 5, y2: 10, fill: BAND_COLOR.uncontrolled },
    ];
    const vasRows = rows.filter((r) => r.vas !== null);
    const smoothRows = rows.filter((r) => r.vasSmoothed !== null);

    const vasPlot = Plot.plot({
      width: w,
      height: 150,
      marginLeft: 44,
      marginRight: 12,
      marginTop: 10,
      x: { type: 'utc', domain: xDomain, ticks: 6, label: null, grid: false },
      y: { domain: [0, 10], label: 'VAS', labelAnchor: 'center', ticks: [0, 2, 5, 10], grid: false },
      marks: [
        ...bands.map((b) =>
          Plot.rect([b], {
            x1: xDomain[0],
            x2: xDomain[1],
            y1: b.y1,
            y2: b.y2,
            fill: b.fill,
            fillOpacity: 0.1,
          }),
        ),
        Plot.ruleY([0]),
        smoothRows.length > 0
          ? Plot.line(smoothRows, { x: 'date', y: 'vasSmoothed', stroke: '#2b2a26', strokeWidth: 1.5, curve: 'monotone-x' })
          : null,
        Plot.dot(vasRows, { x: 'date', y: 'vas', r: 2.5, fill: '#2b2a26', fillOpacity: 0.55 }),
      ],
    });
    charts.push(vasPlot);

    // ── Medication / spray track ────────────────────────────────────────────
    const medRows = rows.filter((r) => r.med);
    const medLabel = document.createElement('div');
    medLabel.className = 'pl-11 text-[10px] text-muted';
    medLabel.textContent = 'Antihistamine / spray days';
    charts.push(medLabel);

    const medPlot = Plot.plot({
      width: w,
      height: 28,
      marginLeft: 44,
      marginRight: 12,
      marginTop: 2,
      marginBottom: 2,
      x: { type: 'utc', domain: xDomain, axis: null },
      y: { domain: [0, 1], axis: null },
      marks: [
        medRows.length > 0 ? Plot.tickX(medRows, { x: 'date', stroke: '#3f7d6e', strokeWidth: 2 }) : null,
      ],
    });
    charts.push(medPlot);

    // ── One slim panel per selected env field ───────────────────────────────
    for (const field of selected) {
      const meta = ENV_FIELD_META[field];
      const fieldRows = points
        .map((p) => ({ date: parseLocalDate(p.date), value: p.env[field] ?? null }))
        .filter((d) => d.value !== null);
      if (fieldRows.length === 0) continue;

      const panel = Plot.plot({
        width: w,
        height: 70,
        marginLeft: 44,
        marginRight: 12,
        marginTop: 6,
        marginBottom: 14,
        x: { type: 'utc', domain: xDomain, ticks: 6, label: null, grid: false },
        y: { label: meta.label, labelAnchor: 'center', ticks: 2, grid: false },
        marks: [
          Plot.ruleY([0], { stroke: '#e9e3d7' }),
          Plot.areaY(fieldRows, { x: 'date', y: 'value', fill: '#3f7d6e', fillOpacity: 0.12, curve: 'monotone-x' }),
          Plot.line(fieldRows, { x: 'date', y: 'value', stroke: '#3f7d6e', strokeWidth: 1.25, curve: 'monotone-x' }),
        ],
      });
      charts.push(panel);
    }

    for (const c of charts) host.append(c);

    return () => {
      host.replaceChildren();
    };
  }, [rows, points, selected, width]);

  function toggleField(f: EnvField) {
    setSelected((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  }

  if (points.length === 0) {
    return <p className="text-sm text-muted">No timeline data in this range yet.</p>;
  }

  return (
    <div className="space-y-3" ref={containerRef}>
      {/* Env field pickers */}
      {envFields.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {envFields.map((f) => {
            const on = selected.includes(f);
            return (
              <button
                key={f}
                type="button"
                onClick={() => toggleField(f)}
                className={`rounded-full border px-2.5 py-1 text-xs transition ${
                  on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-muted'
                }`}
              >
                {ENV_FIELD_META[f].label}
              </button>
            );
          })}
        </div>
      )}

      <div ref={plotRef} className="w-full" />

      <p className="text-xs text-faint">
        Shared time axis, separate panels — never a dual axis. Bands: well &lt;2, partly 2–5, uncontrolled ≥5.
      </p>
    </div>
  );
}
