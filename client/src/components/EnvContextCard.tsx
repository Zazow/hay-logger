import { ENV_FIELD_META, type DailyEntry, type EnvField } from '@hay/shared';

function Metric({ field, value }: { field: EnvField; value: number | null }) {
  if (value === null) return null;
  const meta = ENV_FIELD_META[field];
  return (
    <div className="rounded-xl border border-line bg-paper px-3 py-2">
      <div className="text-xs text-muted">{meta.label}</div>
      <div className="text-lg font-semibold tabular-nums">
        {Math.round(value)}
        <span className="ml-0.5 text-xs font-normal text-faint">{meta.unit}</span>
      </div>
    </div>
  );
}

/** Post-save context: what you actually breathed overnight. */
export function EnvContextCard({ entry }: { entry: DailyEntry }) {
  if (entry.envStatus === 'pending') {
    return <p className="text-sm text-muted">Fetching your local air & weather…</p>;
  }
  if (entry.envStatus === 'failed' || !entry.env) {
    return <p className="text-sm text-muted">Couldn’t reach the weather service — it’ll retry. Your log is saved.</p>;
  }

  const s = entry.env.summary;
  const overnight = (f: EnvField) => s[f]?.overnight.mean ?? null;
  const overnightMax = (f: EnvField) => s[f]?.overnight.max ?? null;

  const airFields: { field: EnvField; value: number | null }[] = [
    { field: 'dust', value: overnightMax('dust') },
    { field: 'pm2_5', value: overnight('pm2_5') },
    { field: 'pm10', value: overnight('pm10') },
    { field: 'us_aqi', value: overnightMax('us_aqi') },
  ];
  const pollenFields: { field: EnvField; value: number | null }[] =
    entry.region === 'europe'
      ? (['grass_pollen', 'birch_pollen', 'olive_pollen', 'ragweed_pollen'] as EnvField[]).map((f) => ({
          field: f,
          value: overnightMax(f),
        }))
      : [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {airFields.map((m) => (
          <Metric key={m.field} field={m.field} value={m.value} />
        ))}
      </div>

      {entry.region === 'saudi' && (
        <p className="text-xs text-muted">
          Pollen species aren’t modelled in Saudi Arabia — dust &amp; particulates are your trackable signal here.
        </p>
      )}

      {pollenFields.some((p) => p.value !== null) && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {pollenFields.map((m) => (
            <Metric key={m.field} field={m.field} value={m.value} />
          ))}
        </div>
      )}
    </div>
  );
}
