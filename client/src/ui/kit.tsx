import type { ButtonHTMLAttributes, ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card p-4 ${className}`}>{children}</div>;
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  return (
    <button className={`${variant === 'primary' ? 'btn-primary' : 'btn-ghost'} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-2">
      <h2 className="text-base font-semibold text-ink">{children}</h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  labels = ['Yes', 'No'],
}: {
  checked: boolean | null;
  onChange: (v: boolean) => void;
  labels?: [string, string];
}) {
  return (
    <div className="inline-flex rounded-full border border-line bg-card p-1">
      {([true, false] as const).map((val, i) => (
        <button
          key={String(val)}
          type="button"
          onClick={() => onChange(val)}
          className={`rounded-full px-5 py-2 text-sm font-medium transition ${
            checked === val ? 'bg-accent text-white' : 'text-muted'
          }`}
        >
          {labels[i]}
        </button>
      ))}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        tone === 'accent' ? 'bg-accent-soft text-accent' : 'bg-paper text-muted border border-line'
      }`}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <div className="text-4xl">{icon}</div>
      <h3 className="font-semibold text-ink">{title}</h3>
      <p className="max-w-xs text-sm text-muted">{body}</p>
    </div>
  );
}

export function Modal({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-xl2 bg-card p-5 shadow-soft safe-bottom sm:rounded-xl2"
        onClick={(e) => e.stopPropagation()}
      >
        {title && <h3 className="mb-3 text-lg font-semibold">{title}</h3>}
        {children}
      </div>
    </div>
  );
}
