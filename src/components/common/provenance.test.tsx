import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EditorialMeta } from '@/domain/kb/schemas';
import { closeDb, DB_NAME } from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { AuditStampBadge } from './AuditStampBadge';
import { DisclaimerFooter } from './DisclaimerFooter';
import { DualCodeBadge } from './DualCodeBadge';
import {
  HighlightableBlock,
  PriorityPicker,
  QuickSummaryAndTips,
} from './StudyToolkit';

const BANNED_JARGON = [
  'IndexedDB',
  'KB v1',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'UNVERIFIED',
  'Leitner SRS',
  'Deterministic',
  'Sync Queue',
  'Outbox',
  'Noop',
  'pending_sme_signoff',
  'sme_verified',
];

async function deleteDatabase(): Promise<void> {
  closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

describe('provenance badges and disclaimer', () => {
  it('renders calm human-readable AuditStampBadge copy with zero raw enum jargon and shows caveatNote', () => {
    const editorial: EditorialMeta = {
      lastVerified: '2026-12',
      standardRef: 'BNS 2023 Gazetted Act',
      confidenceTier: 'VERIFIED_SECONDARY',
      reviewStatus: 'pending_sme_signoff',
      disclaimerKey: 'edu_prep_only',
      caveatNote: 'Check local state mental health rules for admission forms.',
    };

    const { container } = render(<AuditStampBadge editorial={editorial} />);
    const text = container.textContent ?? '';

    expect(text).toContain('Updated 2026-12');
    expect(text).toContain('BNS 2023 Gazetted Act');
    expect(text).toContain('Study draft');
    expect(text).toContain(
      'Check local state mental health rules for admission forms.',
    );

    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }
  });

  it('renders compact AuditStampBadge cleanly for faculty-reviewed content', () => {
    const editorial: EditorialMeta = {
      lastVerified: '2026-12',
      standardRef: 'MHCA 2017',
      confidenceTier: 'VERIFIED_PRIMARY',
      reviewStatus: 'sme_verified',
      disclaimerKey: 'edu_prep_only',
    };

    const { container } = render(
      <AuditStampBadge editorial={editorial} compact />,
    );
    const text = container.textContent ?? '';

    expect(text).toContain('Updated 2026-12');
    expect(text).toContain('MHCA 2017');
    expect(text).toContain('Faculty reviewed');

    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }
  });

  it('renders DualCodeBadge with current and legacy statute pills', () => {
    render(
      <DualCodeBadge
        current={{
          act: 'BNS 2023',
          sections: ['Sec 22'],
          summary: 'Act of a person of unsound mind.',
        }}
        legacy={{
          act: 'IPC',
          sections: ['Sec 84'],
          summary: 'Prior equivalent section.',
        }}
      />,
    );

    expect(screen.getByText('BNS 2023 · Sec 22')).toBeInTheDocument();
    expect(screen.getByText('Old: IPC · Sec 84')).toBeInTheDocument();
  });

  it('renders DualCodeBadge with only current pill when legacy is omitted', () => {
    render(
      <DualCodeBadge
        current={{
          act: 'MHCA 2017',
          sections: ['Sec 89', 'Sec 90'],
          summary: 'Supported admission provisions.',
        }}
      />,
    );

    expect(screen.getByText('MHCA 2017 · Sec 89, Sec 90')).toBeInTheDocument();
    expect(screen.queryByText(/Old:/)).not.toBeInTheDocument();
  });

  it('renders DisclaimerFooter with calm exam-prep note', () => {
    render(<DisclaimerFooter />);
    expect(
      screen.getByText(
        'For DNB Psychiatry exam preparation only — not clinical decision support or legal advice.',
      ),
    ).toBeInTheDocument();
  });
});

describe('StudyToolkit (persisted in local annotations)', () => {
  beforeEach(async () => {
    await deleteDatabase();
  });

  afterEach(async () => {
    await deleteDatabase();
  });

  it('saves and clears priority with PriorityPicker', async () => {
    render(<PriorityPicker entityType="pyq" entityId="pyq-p1-01" />);

    fireEvent.click(screen.getByRole('button', { name: 'High' }));
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation('pyq', 'pyq-p1-01');
      expect(saved?.priority).toBe('high');
    });
    expect(screen.getByRole('button', { name: 'High' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation('pyq', 'pyq-p1-01');
      expect(saved?.priority).toBe('none');
    });
  });

  it('cycles HighlightableBlock tints off -> sage -> amber -> lavender -> off and persists', async () => {
    render(
      <HighlightableBlock
        entityType="ward"
        entityId="ward-clozapine"
        blockKey="anc-cutoff"
        text="Hold clozapine immediately if ANC falls below 1000/mm3."
      />,
    );

    const button = screen.getByRole('button', { name: /Highlight/i });

    fireEvent.click(button);
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'ward',
        'ward-clozapine',
      );
      expect(saved?.highlights).toHaveLength(1);
      expect(saved?.highlights[0].color).toBe('sage');
    });

    fireEvent.click(button);
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'ward',
        'ward-clozapine',
      );
      expect(saved?.highlights).toHaveLength(1);
      expect(saved?.highlights[0].color).toBe('amber');
    });

    fireEvent.click(button);
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'ward',
        'ward-clozapine',
      );
      expect(saved?.highlights).toHaveLength(1);
      expect(saved?.highlights[0].color).toBe('lavender');
    });

    fireEvent.click(button);
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'ward',
        'ward-clozapine',
      );
      expect(saved?.highlights).toHaveLength(0);
    });
  });

  it('expands 60-Second Summary and lets residents add and remove personal tips', async () => {
    render(
      <QuickSummaryAndTips
        entityType="statute"
        entityId="stat-bns-22"
        summary="Unsoundness of mind defense hinges on legal inability at the time of the act."
        memoryTips={['Think legal insanity, not merely psychiatric diagnosis.']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /60-Second Summary/i }));
    expect(
      screen.getByText(
        'Unsoundness of mind defense hinges on legal inability at the time of the act.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tips to Remember/i }));
    expect(
      screen.getByText(
        'Think legal insanity, not merely psychiatric diagnosis.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /\+ Add My Tip/i }));
    const input = screen.getByPlaceholderText(/Write a short memory cue/i);
    fireEvent.change(input, {
      target: { value: 'Compare BNS 22 directly with IPC 84 in viva.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Tip' }));

    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'statute',
        'stat-bns-22',
      );
      expect(saved?.personalTips).toEqual([
        'Compare BNS 22 directly with IPC 84 in viva.',
      ]);
    });
    expect(
      screen.getByText('Compare BNS 22 directly with IPC 84 in viva.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Remove tip/i }));
    await waitFor(async () => {
      const saved = await annotationsRepo.getAnnotation(
        'statute',
        'stat-bns-22',
      );
      expect(saved?.personalTips).toEqual([]);
    });
  });
});
