import { Info } from 'lucide-react';
import type { EditorialMeta } from '@/domain/kb/schemas';

export interface AuditStampBadgeProps {
  editorial: EditorialMeta;
  compact?: boolean;
}

function formatReviewLabel(
  reviewStatus: EditorialMeta['reviewStatus'],
  compact: boolean,
): string {
  if (reviewStatus === 'sme_verified') {
    return 'Faculty reviewed';
  }
  return compact ? 'Study draft' : 'Study draft — review with faculty';
}

export function AuditStampBadge({
  editorial,
  compact = false,
}: AuditStampBadgeProps) {
  const statusLabel = formatReviewLabel(editorial.reviewStatus, compact);
  const displayStandardRef = editorial.standardRef
    .replace(/\s*\(YouTube oEmbed verified\)/gi, '')
    .replace(/\boEmbed\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return (
    <div className="flex flex-col gap-1.5">
      <p
        className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[var(--muted)] ${
          compact ? 'text-[11px] leading-snug' : 'text-xs leading-relaxed'
        }`}
      >
        <span className="tabular-nums">Updated {editorial.lastVerified}</span>
        <span aria-hidden="true">·</span>
        <span>{displayStandardRef}</span>
        <span aria-hidden="true">·</span>
        <span>{statusLabel}</span>
      </p>

      {editorial.caveatNote && (
        <div
          role="note"
          className="flex items-start gap-2 rounded-xl border border-[var(--amber)]/25 bg-[var(--amber-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--amber)]"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{editorial.caveatNote}</span>
        </div>
      )}
    </div>
  );
}
