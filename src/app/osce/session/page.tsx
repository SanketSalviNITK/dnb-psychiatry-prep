import { Suspense } from 'react';
import { OsceSessionClient } from '@/components/osce/OsceSessionClient';

export default function OsceSessionPage() {
  return (
    <Suspense
      fallback={
        <div className="atmospheric-mist flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-6 py-4 text-sm text-[var(--muted)]">
            Opening OSCE station...
          </div>
        </div>
      }
    >
      <OsceSessionClient />
    </Suspense>
  );
}
