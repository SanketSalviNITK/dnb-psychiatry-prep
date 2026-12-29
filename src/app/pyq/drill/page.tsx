import { Suspense } from 'react';
import { PyqDrillClient } from '@/components/pyq/PyqDrillClient';

export default function PyqDrillPage() {
  return (
    <Suspense
      fallback={
        <div className="atmospheric-mist flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-6 py-4 text-sm text-[var(--muted)]">
            Opening essay...
          </div>
        </div>
      }
    >
      <PyqDrillClient />
    </Suspense>
  );
}
