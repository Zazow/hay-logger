import type { ControlBand, ControlSummary } from '@hay/shared';
import { CONTROL_BAND_LABEL } from '@hay/shared';
import { BAND_COLOR, pct } from '../lib/format';

const BANDS: ControlBand[] = ['well', 'partly', 'uncontrolled'];

function fmt(n: number | null, digits = 1): string {
  if (n === null || Number.isNaN(n)) return '—';
  return n.toFixed(digits);
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-paper px-3 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-semibold tabular-nums">
        {value}
        {sub && <span className="ml-1 text-xs font-normal text-faint">{sub}</span>}
      </div>
    </div>
  );
}

/**
 * Headline control summary: band distribution, central tendency, adherence, and
 * the ARIA classification — the clinical "how are you doing" block.
 */
export function ControlSummaryCard({ summary, title }: { summary: ControlSummary; title?: string }) {
  const total = BANDS.reduce((acc, b) => acc + summary.bandCounts[b], 0);
  const iqr = summary.iqr;

  return (
    <div className="space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
            {summary.ariaClass}
          </span>
        </div>
      )}

      {/* Stacked band bar */}
      <div>
        <div className="flex h-3 overflow-hidden rounded-full bg-paper">
          {total > 0 &&
            BANDS.map((b) =>
              summary.bandCounts[b] > 0 ? (
                <div
                  key={b}
                  style={{ width: `${(summary.bandCounts[b] / total) * 100}%`, backgroundColor: BAND_COLOR[b] }}
                  title={`${CONTROL_BAND_LABEL[b]}: ${pct(summary.bandPct[b])}`}
                />
              ) : null,
            )}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {BANDS.map((b) => (
            <span key={b} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: BAND_COLOR[b] }} />
              {CONTROL_BAND_LABEL[b]} {pct(summary.bandPct[b])}
            </span>
          ))}
        </div>
      </div>

      {!title && (
        <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
          ARIA: {summary.ariaClass}
        </span>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Mean VAS" value={fmt(summary.meanVas)} />
        <Stat
          label="Median VAS"
          value={fmt(summary.medianVas)}
          sub={iqr ? `IQR ${fmt(iqr[0])}–${fmt(iqr[1])}` : undefined}
        />
        <Stat label="Days uncontrolled" value={String(summary.bandCounts.uncontrolled)} />
        <Stat
          label="Spray adherence"
          value={summary.nasalSprayAdherencePct === null ? '—' : `${summary.nasalSprayAdherencePct}%`}
        />
        <Stat label="Antihistamine days" value={String(summary.antihistamineDays)} />
        <Stat
          label="Bad streaks"
          value={String(summary.uncontrolledStreaks)}
          sub={summary.uncontrolledStreaks === 1 ? 'episode' : 'episodes'}
        />
      </div>

      {summary.uncontrolledStreaks > 0 && (
        <p className="text-xs text-muted">
          {summary.uncontrolledStreaks} {summary.uncontrolledStreaks === 1 ? 'episode' : 'episodes'} of 3+ consecutive
          uncontrolled days.
        </p>
      )}
    </div>
  );
}
