import type { SymptomTag } from '@hay/shared';

export function SymptomChips({
  tags,
  selected,
  onToggle,
}: {
  tags: SymptomTag[];
  selected: Set<number>;
  onToggle: (id: number) => void;
}) {
  const active = tags.filter((t) => t.isActive);
  return (
    <div className="flex flex-wrap gap-2">
      {active.map((t) => {
        const on = selected.has(t.id);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onToggle(t.id)}
            className={`chip ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-muted'}`}
          >
            <span>{t.emoji}</span>
            {t.label}
          </button>
        );
      })}
      {active.length === 0 && <p className="text-sm text-muted">No symptom tags yet — add some in Settings.</p>}
    </div>
  );
}
