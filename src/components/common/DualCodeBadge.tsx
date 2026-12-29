import type { StatuteCitation } from '@/domain/kb/schemas';

export interface DualCodeBadgeProps {
  current: StatuteCitation;
  legacy?: StatuteCitation;
}

export function DualCodeBadge({ current, legacy }: DualCodeBadgeProps) {
  const currentLabel = `${current.act} · ${current.sections.join(', ')}`;
  const legacyLabel = legacy
    ? `Old: ${legacy.act} · ${legacy.sections.join(', ')}`
    : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center rounded-full border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
        {currentLabel}
      </span>
      {legacyLabel && (
        <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--muted)]">
          {legacyLabel}
        </span>
      )}
    </div>
  );
}
