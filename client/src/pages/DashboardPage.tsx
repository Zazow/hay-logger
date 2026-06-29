import { useEffect, useState } from 'react';
import type { DashboardResponse, Region } from '@hay/shared';
import { api } from '../api/client';
import { todayLocal } from '../lib/geo';
import { REGION_LABEL } from '../lib/format';
import { Card, EmptyState, SectionTitle, Spinner } from '../ui/kit';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { ControlSummaryCard } from '../components/ControlSummaryCard';
import { Timeline } from '../components/Timeline';
import { CoveragePanel } from '../components/CoveragePanel';

type RangeKey = '28d' | '90d' | 'all';

const RANGES: { key: RangeKey; label: string }[] = [
  { key: '28d', label: '28 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All' },
];

/** Map a range key to from/to dates. "all" reaches back to a wide floor. */
function rangeToDates(key: RangeKey): { from: string; to: string } {
  const to = todayLocal();
  if (key === 'all') return { from: '2000-01-01', to };
  const days = key === '28d' ? 28 : 90;
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return { from: `${y}-${m}-${day}`, to };
}

const REGION_ORDER: Region[] = ['saudi', 'europe', 'other'];

export default function DashboardPage() {
  const [range, setRange] = useState<RangeKey>('90d');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const { from, to } = rangeToDates(range);
    api
      .dashboard(from, to)
      .then((d) => {
        if (!cancelled) setData(d);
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

  const regions = data
    ? REGION_ORDER.filter((r): r is Region => Boolean(data.byRegion[r]))
    : [];
  const multiRegion = regions.length > 1;
  const hasData = data && data.summary.daysLogged > 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Insights</h1>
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
      </header>

      <p className="text-xs text-muted">
        Patterns here are descriptive. Trigger analysis needs months of data — coming once you've logged enough.
      </p>

      {loading && <Spinner label="Loading insights…" />}
      {error && !loading && <p className="text-sm text-uncontrolled">{error}</p>}

      {!loading && !error && !hasData && (
        <EmptyState
          icon="📊"
          title="No entries yet"
          body="Log a few mornings and your calendar, control summary, and timeline will appear here."
        />
      )}

      {!loading && !error && hasData && data && (
        <>
          <Card>
            <SectionTitle hint="Cell colour = how bad it was (VAS 0–10). Toggle the extra layers below.">
              Calendar
            </SectionTitle>
            <CalendarHeatmap cells={data.calendar} />
          </Card>

          <Card>
            <SectionTitle hint="ARIA control bands across the whole range.">Control summary</SectionTitle>
            <ControlSummaryCard summary={data.summary} />
          </Card>

          <Card>
            <SectionTitle hint="VAS with control bands over aligned exposure panels — shared time axis.">
              Timeline
            </SectionTitle>
            <Timeline points={data.timeline} envFields={data.availableEnvFields} />
          </Card>

          {multiRegion && (
            <Card>
              <SectionTitle hint="Saudi and Europe are never pooled — each location reads on its own.">
                By location
              </SectionTitle>
              <div className="space-y-5">
                {regions.map((r) => {
                  const summary = data.byRegion[r];
                  if (!summary) return null;
                  return <ControlSummaryCard key={r} summary={summary} title={REGION_LABEL[r]} />;
                })}
              </div>
            </Card>
          )}

          <Card>
            <SectionTitle>Data coverage</SectionTitle>
            <CoveragePanel summary={data.summary} />
          </Card>
        </>
      )}
    </div>
  );
}
