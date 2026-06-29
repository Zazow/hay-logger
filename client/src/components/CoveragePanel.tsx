import type { ControlSummary } from '@hay/shared';
import { pct } from '../lib/format';

/**
 * Data-coverage honesty panel: how much of the range was actually logged, with
 * an explicit note about informative missingness (skipped days aren't random).
 */
export function CoveragePanel({ summary }: { summary: ControlSummary }) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-2xl font-semibold tabular-nums">{pct(summary.completeness)}</div>
          <div className="text-sm text-muted">days logged in range</div>
        </div>
        <div className="text-right text-sm text-muted tabular-nums">
          {summary.daysLogged} of {summary.daysInRange} days
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-paper">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${Math.round(summary.completeness * 100)}%` }}
        />
      </div>

      <p className="text-xs text-muted">
        Skipped days tend to cluster with bad days — interpret gaps with that in mind.
      </p>
    </div>
  );
}
