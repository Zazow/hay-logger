import { vasBand, type CalendarCell, type ControlBand, type ControlSummary, type EnvField, type TimelinePoint } from '@hay/shared';
import { Card, SectionTitle } from '../ui/kit';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { ControlSummaryCard } from '../components/ControlSummaryCard';
import { CoveragePanel } from '../components/CoveragePanel';
import { Timeline } from '../components/Timeline';
import { AntihistamineFab } from '../components/AntihistamineFab';

// ── Deterministic fake season of data (no API needed) ────────────────────────

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function makeCells(): CalendarCell[] {
  const cells: CalendarCell[] = [];
  const start = new Date(2026, 2, 23); // ~13 weeks back
  for (let i = 0; i < 92; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const logged = i % 9 !== 4 && i % 14 !== 9; // scattered missing days
    const wave = Math.sin(i / 6) * 2.3 + Math.sin(i / 2.1) * 1.1;
    const europe = i >= 58 && i <= 71; // a two-week Europe trip
    const vasRaw = 4.6 + wave + (europe ? -0.6 : 0.4);
    const vas = logged ? Math.max(0, Math.min(10, Math.round(vasRaw))) : null;
    const dust = europe
      ? Math.round(8 + Math.abs(Math.sin(i)) * 14)
      : Math.round(50 + Math.abs(Math.sin(i / 3)) * 140 + (i % 11 === 0 ? 320 : 0));
    const ah = logged && vas !== null && vas >= 5 ? (i % 4 === 0 ? 2 : 1) : 0;
    cells.push({
      date: isoOf(d),
      vas,
      band: vas === null ? null : vasBand(vas),
      nasalSprayTaken: logged ? i % 3 !== 0 : null,
      antihistamineCount: ah,
      region: logged ? (europe ? 'europe' : 'saudi') : null,
      dust: logged ? dust : null,
      pm2_5: logged ? Math.round(dust * 0.45) : null,
      logged,
    });
  }
  return cells;
}

function makeTimeline(cells: CalendarCell[]): TimelinePoint[] {
  const logged = cells.filter((c) => c.logged);
  return logged.map((c, i) => {
    const window = logged.slice(Math.max(0, i - 6), i + 1).map((x) => x.vas ?? 0);
    const sm = window.reduce((a, b) => a + b, 0) / window.length;
    const env: Partial<Record<EnvField, number | null>> = {
      dust: c.dust,
      pm2_5: c.pm2_5,
      us_aqi: c.dust === null ? null : Math.round(40 + (c.dust ?? 0) * 0.3),
      grass_pollen: c.region === 'europe' ? Math.round(10 + Math.abs(Math.sin(i)) * 40) : null,
    };
    return {
      date: c.date,
      vas: c.vas,
      vasSmoothed: Math.round(sm * 10) / 10,
      region: c.region,
      nasalSprayTaken: c.nasalSprayTaken,
      antihistamineCount: c.antihistamineCount,
      env,
    };
  });
}

// Mirror the server's streak logic: episodes of 3+ consecutive calendar days with VAS ≥ 5.
function countStreaks(logged: CalendarCell[]): number {
  const sorted = [...logged].sort((a, b) => a.date.localeCompare(b.date));
  const nextDay = (ds: string) => {
    const d = new Date(`${ds}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };
  let episodes = 0;
  let run = 0;
  let prev: string | null = null;
  for (const c of sorted) {
    const uncontrolled = (c.vas ?? 0) >= 5;
    const consecutive = prev !== null && nextDay(prev) === c.date;
    if (uncontrolled && consecutive) run += 1;
    else if (uncontrolled) run = 1;
    else run = 0;
    if (run === 3) episodes += 1;
    prev = c.date;
  }
  return episodes;
}

function makeSummary(cells: CalendarCell[], daysInRange: number): ControlSummary {
  const logged = cells.filter((c) => c.logged && c.vas !== null);
  const vass = logged.map((c) => c.vas as number);
  const bandCounts: Record<ControlBand, number> = { well: 0, partly: 0, uncontrolled: 0 };
  for (const v of vass) bandCounts[vasBand(v)] += 1;
  const n = vass.length || 1;
  const sorted = [...vass].sort((a, b) => a - b);
  const mean = Math.round((vass.reduce((a, b) => a + b, 0) / n) * 10) / 10;
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const sprayDays = logged.filter((c) => c.nasalSprayTaken).length;
  const symptomaticFraction = logged.filter((c) => (c.vas ?? 0) >= 2).length / n;
  const uncontrolledPct = bandCounts.uncontrolled / n;
  const persistence = symptomaticFraction >= 4 / 7 ? 'Persistent' : 'Intermittent';
  const severity = uncontrolledPct >= 0.2 || mean >= 5 ? 'moderate–severe' : 'mild';
  return {
    daysLogged: logged.length,
    daysInRange,
    completeness: Math.round((logged.length / daysInRange) * 100) / 100,
    meanVas: mean,
    medianVas: median,
    iqr: [sorted[Math.floor(sorted.length * 0.25)] ?? 0, sorted[Math.floor(sorted.length * 0.75)] ?? 0],
    bandCounts,
    bandPct: { well: bandCounts.well / n, partly: bandCounts.partly / n, uncontrolled: bandCounts.uncontrolled / n },
    uncontrolledStreaks: countStreaks(logged),
    nasalSprayAdherencePct: Math.round((sprayDays / n) * 100),
    antihistamineDays: logged.filter((c) => c.antihistamineCount > 0).length,
    ariaClass: `${persistence}, ${severity}`,
  };
}

export default function DemoPage() {
  const cells = makeCells();
  const timeline = makeTimeline(cells);
  const summary = makeSummary(cells, 92);
  const saudi = makeSummary(cells.filter((c) => c.region === 'saudi'), 78);
  const europe = makeSummary(cells.filter((c) => c.region === 'europe'), 14);
  const envFields: EnvField[] = ['dust', 'pm2_5', 'us_aqi', 'grass_pollen'];

  return (
    <div className="mx-auto max-w-2xl px-4 pb-28 pt-4 safe-top">
      <div className="mb-3 rounded-xl bg-partly/15 px-3 py-2 text-xs text-ink">
        🧪 <b>Demo</b> — fake data for visual testing at <code>/__demo</code>. Not part of the real app.
      </div>

      <h1 className="mb-3 text-xl font-semibold">Insights (demo)</h1>

      <Card className="mb-4">
        <SectionTitle hint="Cell colour = your 0–10 VAS. Tap any day for detail.">Calendar</SectionTitle>
        <CalendarHeatmap cells={cells} />
      </Card>

      <Card className="mb-4">
        <SectionTitle>Control summary</SectionTitle>
        <ControlSummaryCard summary={summary} />
      </Card>

      <Card className="mb-4">
        <SectionTitle hint="Symptom vs exposures on a shared timeline.">Timeline</SectionTitle>
        <Timeline points={timeline} envFields={envFields} />
      </Card>

      <Card className="mb-4">
        <SectionTitle>By region (never pooled)</SectionTitle>
        <div className="space-y-4">
          <ControlSummaryCard summary={saudi} title="Saudi Arabia" />
          <ControlSummaryCard summary={europe} title="Europe" />
        </div>
      </Card>

      <Card className="mb-4">
        <SectionTitle>Coverage</SectionTitle>
        <CoveragePanel summary={summary} />
      </Card>

      <AntihistamineFab />
    </div>
  );
}
