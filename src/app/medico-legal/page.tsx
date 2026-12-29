import { Suspense } from 'react';
import { MedicoLegalClient } from '@/components/legal/MedicoLegalClient';

export default function MedicoLegalPage() {
  return (
    <Suspense
      fallback={
        <div className="atmospheric-mist flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-6 py-4 text-sm text-[var(--muted)]">
            Opening Indian laws and guidelines...
          </div>
        </div>
      }
    >
      <MedicoLegalClient />
    </Suspense>
  );
}
