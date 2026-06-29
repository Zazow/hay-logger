import { vasBand, CONTROL_BAND_LABEL } from '@hay/shared';
import { vasColor } from '../lib/format';

/**
 * The primary measure: a 0–10 VAS slider that starts UNTOUCHED and must be
 * moved to register a value (no pre-filled default → no accidental bias).
 */
export function VasSlider({
  value,
  touched,
  onChange,
}: {
  value: number;
  touched: boolean;
  onChange: (v: number) => void;
}) {
  const display = touched ? value : 5;
  const fillPct = (display / 10) * 100;
  const track = touched
    ? `linear-gradient(90deg, ${vasColor(0)} 0%, ${vasColor(value)} ${fillPct}%, #f1ece2 ${fillPct}%, #f1ece2 100%)`
    : '#f1ece2';

  const band = touched ? vasBand(value) : null;

  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-5xl font-bold tabular-nums" style={{ color: touched ? vasColor(value) : '#a8a294' }}>
            {touched ? value.toFixed(0) : '–'}
          </div>
          <div className="text-sm text-muted">
            {band ? CONTROL_BAND_LABEL[band] : 'Move the slider to set how you feel'}
          </div>
        </div>
        <div className="text-right text-xs text-faint">
          0 = none
          <br />
          10 = worst ever
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={10}
        step={1}
        value={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`vas-range mt-4 ${touched ? '' : 'untouched'}`}
        style={{ background: track }}
        aria-label="Overall hay-fever severity, 0 to 10"
      />
      <div className="mt-1 flex justify-between px-1 text-[11px] text-faint">
        {Array.from({ length: 11 }, (_, i) => (
          <span key={i}>{i}</span>
        ))}
      </div>
    </div>
  );
}
