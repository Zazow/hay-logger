import { useEffect, useState, type ReactNode } from 'react';
import type { DailyEntry, EnvField, Region, ReportRange, ReportResponse } from '@hay/shared';
import { vasBand, CONTROL_BAND_LABEL } from '@hay/shared';
import { api } from '../api/client';
import { formatLongDate, pct, REGION_LABEL } from '../lib/format';
import { Button, EmptyState, Spinner } from '../ui/kit';
import { ControlSummaryCard } from '../components/ControlSummaryCard';
import { Timeline } from '../components/Timeline';

const RANGES: { key: ReportRange; label: string }[] = [
  { key: '28d', label: '28 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All' },
];

const REGION_ORDER: Region[] = ['saudi', 'europe', 'other'];

/** Default env panels for the report figure (those present win, else fall back). */
function reportEnvFields(timeline: ReportResponse['timeline']): EnvField[] {
  const present = new Set<EnvField>();
  for (const p of timeline) {
    for (const k of Object.keys(p.env) as EnvField[]) {
      if (p.env[k] != null) present.add(k);
    }
  }
  return Array.from(present);
}

export default function ReportPage() {
  const [range, setRange] = useState<ReportRange>('90d');
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .report(range)
      .then((r) => {
        if (!cancelled) setReport(r);
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const regions = report ? REGION_ORDER.filter((r): r is Region => Boolean(report.byRegion[r])) : [];
  const hasData = report && report.summary.daysLogged > 0;

  return (
    <div className="space-y-4">
      {/* Controls — hidden in print */}
      <header className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Report</h1>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-line bg-card p-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  range === r.key ? 'bg-accent text-white' : 'text-muted'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button className="no-print" onClick={() => window.print()}>
            🖨 Print / Save PDF
          </Button>
        </div>
      </header>

      {loading && <Spinner label="Building report…" />}
      {error && !loading && <p className="text-sm text-uncontrolled">{error}</p>}

      {!loading && !error && !hasData && (
        <EmptyState icon="📄" title="Nothing to report yet" body="Log some mornings and a clinical report will assemble here." />
      )}

      {!loading && !error && hasData && report && (
        <div className="print-page card space-y-6 p-6">
          <ReportHeader report={report} />

          <Section title="Control summary">
            <ControlSummaryCard summary={report.summary} />
          </Section>

          {regions.length > 1 && (
            <Section title="By location" hint="Saudi and Europe are never pooled.">
              <div className="space-y-5">
                {regions.map((r) => {
                  const summary = report.byRegion[r];
                  if (!summary) return null;
                  return <ControlSummaryCard key={r} summary={summary} title={REGION_LABEL[r]} />;
                })}
              </div>
            </Section>
          )}

          <Section title="Medication & adherence">
            <MedicationTable report={report} />
          </Section>

          <Section title="Timeline" hint="VAS with control bands over aligned exposure panels (shared time axis).">
            <Timeline points={report.timeline} envFields={reportEnvFields(report.timeline)} />
          </Section>

          <Section title="Top symptom tags">
            <TopTags report={report} />
          </Section>

          <LimitationsBox />

          <Section title="Appendix — daily data">
            <AppendixTable entries={report.entries} />
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function ReportHeader({ report }: { report: ReportResponse }) {
  const s = report.summary;
  return (
    <header className="space-y-2 border-b border-line pb-4">
      <h1 className="text-xl font-semibold">Hay Fever Symptom Report</h1>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted sm:grid-cols-3">
        <div>
          <span className="text-faint">Range</span>
          <div className="text-ink">{report.range.label}</div>
          <div className="text-xs">
            {formatLongDate(report.range.from)} – {formatLongDate(report.range.to)}
          </div>
        </div>
        <div>
          <span className="text-faint">Days logged</span>
          <div className="text-ink tabular-nums">
            {s.daysLogged} / {s.daysInRange} · {pct(s.completeness)}
          </div>
        </div>
        <div>
          <span className="text-faint">Nasal spray</span>
          <div className="text-ink">{report.nasalSprayName || '—'}</div>
        </div>
        <div className="col-span-2 sm:col-span-3">
          <span className="text-faint">Generated</span>{' '}
          <span className="text-ink">{new Date(report.generatedAt).toLocaleString()}</span>
        </div>
      </div>
      <p className="text-xs text-faint">
        Scoring: VAS 0–10, ARIA bands — well &lt;2 / partly 2–&lt;5 / uncontrolled ≥5.
      </p>
    </header>
  );
}

function MedicationTable({ report }: { report: ReportResponse }) {
  const adherence = report.summary.nasalSprayAdherencePct;
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-xl border border-line bg-paper px-3 py-2">
        Nasal spray adherence: <span className="font-semibold">{adherence === null ? '—' : `${adherence}%`}</span>{' '}
        <span className="text-muted">· {report.summary.antihistamineDays} antihistamine days</span>
      </div>
      {report.medications.length > 0 ? (
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1 font-medium">Medication</th>
              <th className="py-1 font-medium">Active ingredient</th>
              <th className="py-1 text-right font-medium">Days used</th>
            </tr>
          </thead>
          <tbody>
            {report.medications.map((m) => (
              <tr key={m.name} className="border-t border-line">
                <td className="py-1.5">{m.name}</td>
                <td className="py-1.5 text-muted">{m.activeIngredient ?? '—'}</td>
                <td className="py-1.5 text-right tabular-nums">{m.days}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted">No antihistamine events in this range.</p>
      )}
      <p className="text-xs text-faint">
        Antihistamine use is a severity marker (reactive self-treatment), not an exposure.
      </p>
    </div>
  );
}

function TopTags({ report }: { report: ReportResponse }) {
  if (report.topTags.length === 0) return <p className="text-sm text-muted">No symptoms tagged in this range.</p>;
  const max = Math.max(...report.topTags.map((t) => t.count), 1);
  return (
    <ul className="space-y-1.5">
      {report.topTags.map((t) => (
        <li key={t.label} className="flex items-center gap-3 text-sm">
          <span className="w-36 shrink-0 truncate">
            {t.emoji} {t.label}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${(t.count / max) * 100}%` }} />
          </span>
          <span className="w-16 text-right text-muted tabular-nums">
            {t.count} · {t.pct}%
          </span>
        </li>
      ))}
    </ul>
  );
}

function LimitationsBox() {
  return (
    <div className="rounded-xl border border-line bg-paper px-4 py-3">
      <h3 className="text-sm font-semibold text-ink">Limitations</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        This is an n-of-1 observational record. Single location-time sampling; medication and seasonal factors confound
        it; environmental variables co-move and cannot be cleanly separated. Patterns are associations and hypotheses to
        discuss — not proven triggers.
      </p>
    </div>
  );
}

const APPENDIX_ENV: EnvField[] = ['dust', 'pm2_5', 'us_aqi'];

function overnight(entry: DailyEntry, field: EnvField): number | null {
  return entry.env?.summary[field]?.overnight.mean ?? null;
}

function AppendixTable({ entries }: { entries: DailyEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted">No entries.</p>;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-muted">
            <th className="py-1 pr-2 font-medium">Date</th>
            <th className="py-1 pr-2 font-medium">VAS</th>
            <th className="py-1 pr-2 font-medium">Band</th>
            <th className="py-1 pr-2 font-medium">Tags</th>
            <th className="py-1 pr-2 font-medium">Spray</th>
            <th className="py-1 pr-2 font-medium">Region</th>
            <th className="py-1 pr-2 text-right font-medium">Dust</th>
            <th className="py-1 pr-2 text-right font-medium">PM2.5</th>
            <th className="py-1 text-right font-medium">US AQI</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((e) => {
            const band = vasBand(e.vas);
            return (
              <tr key={e.date} className="border-t border-line">
                <td className="py-1 pr-2 tabular-nums">{formatLongDate(e.date)}</td>
                <td className="py-1 pr-2 tabular-nums">{e.vas}</td>
                <td className="py-1 pr-2">{CONTROL_BAND_LABEL[band]}</td>
                <td className="py-1 pr-2 tabular-nums">{e.tagIds.length}</td>
                <td className="py-1 pr-2">{e.nasalSprayTaken ? 'yes' : 'no'}</td>
                <td className="py-1 pr-2">{e.region ? REGION_LABEL[e.region] : '—'}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{fmtNum(overnight(e, APPENDIX_ENV[0]!))}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{fmtNum(overnight(e, APPENDIX_ENV[1]!))}</td>
                <td className="py-1 text-right tabular-nums">{fmtNum(overnight(e, APPENDIX_ENV[2]!))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function fmtNum(n: number | null): string {
  return n === null ? '—' : String(Math.round(n));
}
