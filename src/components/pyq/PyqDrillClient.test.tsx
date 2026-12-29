import 'fake-indexeddb/auto';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/components/common/ThemeProvider';
import { KB_BUNDLE } from '@/content/kb/bundle';
import { buildEssaySegments } from '@/domain/timer/clock';
import { closeDb, DB_NAME, getDb } from '@/storage/db';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { pyqRepo } from '@/storage/repositories/pyq.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';
import { PyqAnalysisTab } from './PyqAnalysisTab';
import { PyqDrillClient } from './PyqDrillClient';

let mockSearchParams = new URLSearchParams();

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
  usePathname: () => '/pyq/drill/',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const BANNED_JARGON = [
  'IndexedDB',
  'KB v1',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'UNVERIFIED',
  'Deterministic',
  'Outbox',
  'pending_sme_signoff',
  'sme_verified',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function deleteDatabase(): Promise<void> {
  closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

function renderDrill() {
  return render(
    <ThemeProvider>
      <PyqDrillClient />
    </ThemeProvider>,
  );
}

describe('PyqDrillClient', () => {
  beforeEach(async () => {
    mockSearchParams = new URLSearchParams();
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('renders calm Question not found recovery view when ?id= is missing', async () => {
    mockSearchParams = new URLSearchParams();
    renderDrill();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Question not found/i }),
      ).toBeInTheDocument();
    });

    const backLink = screen.getByRole('link', { name: /Question Bank/i });
    expect(backLink).toHaveAttribute('href', '/pyq/');
  });

  it('renders calm Question not found recovery view when ?id= is invalid', async () => {
    mockSearchParams = new URLSearchParams('id=pyq-does-not-exist');
    renderDrill();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Question not found/i }),
      ).toBeInTheDocument();
    });

    const backLink = screen.getByRole('link', { name: /Question Bank/i });
    expect(backLink).toHaveAttribute('href', '/pyq/');
  });

  it('transitions immediately to Examiner Checklist on expired timer restore, preserves draft, computes Section Marks, and saves graded attempt', async () => {
    const pyq = KB_BUNDLE.pyqs.find((q) => q.id === 'pyq-p1-02');
    expect(pyq).toBeDefined();
    if (!pyq) return;

    mockSearchParams = new URLSearchParams(`id=${pyq.id}`);

    // Seed saved local draft + expired wall-clock timer anchor (20 min ago).
    await pyqRepo.saveDraft({
      id: 'draft-p1-02',
      pyqId: pyq.id,
      subpartDrafts: {
        a: 'dlPFC executive appraisal; vmPFC value & extinction.',
        b: 'Amygdala salience and hippocampus HPA negative feedback.',
        c: 'Top-down CBT, left dlPFC rTMS, sgACC BA25.',
      },
      checkedRubricIds: [],
      sectionScores: {},
      scoreAwarded: 0,
      elapsedSec: 900,
    });

    await timerRepo.saveTimer({
      sessionId: pyq.id,
      kind: 'essay_18m',
      startedAtMs: Date.now() - 20 * 60_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: buildEssaySegments(pyq.subparts),
    });

    const { container } = renderDrill();

    // Must immediately open Examiner Checklist with expired banner — never stuck at 00:00 active screen.
    await waitFor(() => {
      const statusBanner = screen.getByRole('status');
      expect(
        within(statusBanner).getByText('Time expired (18:00)'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: /Examiner Checklist/i }),
    ).toBeInTheDocument();

    // Preserved outline bullets are visible.
    expect(
      screen.getByText(/dlPFC executive appraisal; vmPFC value & extinction\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Top-down CBT, left dlPFC rTMS, sgACC BA25\./i),
    ).toBeInTheDocument();

    // Collapsible 60-Second Summary & Tips to Remember.
    fireEvent.click(screen.getByRole('button', { name: /60-Second Summary/i }));
    expect(screen.getByText(pyq.summary)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tips to Remember/i }));
    expect(screen.getByText(pyq.memoryTips[0])).toBeInTheDocument();

    // Diagram hint box and calm provenance badges.
    expect(
      screen.getByText(/Draw This Diagram \/ Table for Examiners/i),
    ).toBeInTheDocument();
    expect(screen.getByText(pyq.digitalEvalDiagramHint)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`Updated ${pyq.editorial.lastVerified}`)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'For DNB Psychiatry exam preparation only — not clinical decision support or legal advice.',
      ),
    ).toBeInTheDocument();

    // Check rubric items across Parts A, B, and C and verify live Section Marks.
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(pyq.subparts[0].rubricItems[0].text), 'i'),
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(pyq.subparts[0].rubricItems[1].text), 'i'),
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(pyq.subparts[1].rubricItems[0].text), 'i'),
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(pyq.subparts[2].rubricItems[0].text), 'i'),
      }),
    );

    expect(screen.getByText(/Part A:\s*2\/3/i)).toBeInTheDocument();
    expect(screen.getByText(/Part B:\s*1\/3/i)).toBeInTheDocument();
    expect(screen.getByText(/Part C:\s*1\.5\/4/i)).toBeInTheDocument();
    expect(screen.getByText(/Total:\s*4\.5\/10/i)).toBeInTheDocument();

    // Zero banned jargon anywhere in rendered DOM.
    const text = container.textContent ?? '';
    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }

    // Save Section Marks persists graded attempt to pyq_attempts + outbox and clears active_timers.
    fireEvent.click(
      screen.getByRole('button', { name: /Save Section Marks/i }),
    );

    await waitFor(async () => {
      const saved = await pyqRepo.getLatestAttempt(pyq.id);
      expect(saved?.status).toBe('graded');
      expect(saved?.scoreAwarded).toBe(4.5);
      expect(saved?.sectionScores).toEqual({ a: 2, b: 1, c: 1.5 });
      const activeTimer = await timerRepo.getTimer(pyq.id);
      expect(activeTimer).toBeNull();
    });

    const db = await getDb();
    const outbox = await db.getAll('sync_outbox');
    expect(outbox.some((item) => item.entityType === 'pyq_attempt')).toBe(true);

    // Toggling a rubric checkbox after saving graded marks must not shadow it with a draft.
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(pyq.subparts[0].rubricItems[2].text), 'i'),
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 1650));
    const latestAfterToggle = await pyqRepo.getLatestAttempt(pyq.id);
    expect(latestAfterToggle?.status).toBe('graded');
    expect(latestAfterToggle?.scoreAwarded).toBe(4.5);
  }, 15_000);

  it('flushes pending outline draft to pyqRepo immediately on unmount within <1500ms', async () => {
    const pyq = KB_BUNDLE.pyqs.find((q) => q.id === 'pyq-p1-03')!;
    mockSearchParams = new URLSearchParams(`id=${pyq.id}`);

    const { unmount } = renderDrill();

    await waitFor(() => {
      expect(screen.getByText(pyq.title)).toBeInTheDocument();
    });

    const partAInput = screen.getByLabelText(/Part A outline/i);
    fireEvent.change(partAInput, {
      target: {
        value: 'Stream is tempo/continuity; form is logical structure.',
      },
    });

    // Unmount immediately before the 1500ms debounce timer fires.
    unmount();

    await waitFor(async () => {
      const draft = await pyqRepo.getLatestAttempt(pyq.id);
      expect(draft?.status).toBe('draft');
      expect(draft?.subpartDrafts.a).toBe(
        'Stream is tempo/continuity; form is logical structure.',
      );
    });

    const db = await getDb();
    expect(await db.getAll('sync_outbox')).toHaveLength(0);
  });

  it('saves outline draft locally without touching sync_outbox and transitions to Examiner Checklist on Finish & Self-Grade', async () => {
    const pyq = KB_BUNDLE.pyqs[0];
    mockSearchParams = new URLSearchParams(`id=${pyq.id}`);

    renderDrill();

    await waitFor(() => {
      expect(screen.getByText(pyq.title)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Start 18:00/i }));

    await waitFor(async () => {
      const timer = await timerRepo.getTimer(pyq.id);
      expect(timer?.startedAtMs).not.toBeNull();
    });

    const partAInput = screen.getByLabelText(/Part A outline/i);
    fireEvent.change(partAInput, {
      target: { value: 'Mesolimbic pathway drives positive symptoms.' },
    });

    // Wait for 1500ms debounced local autosave.
    await waitFor(
      async () => {
        const draft = await pyqRepo.getLatestAttempt(pyq.id);
        expect(draft?.status).toBe('draft');
        expect(draft?.subpartDrafts.a).toBe(
          'Mesolimbic pathway drives positive symptoms.',
        );
      },
      { timeout: 3000 },
    );

    const db = await getDb();
    const outboxBeforeGrade = await db.getAll('sync_outbox');
    expect(outboxBeforeGrade).toHaveLength(0);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Finish & Self-Grade/i }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Examiner Checklist/i }),
      ).toBeInTheDocument();
    });
  });

  it('transitions to Examiner Checklist on focus/visibilitychange wakeup when timer expires while tab is hidden', async () => {
    const pyq = KB_BUNDLE.pyqs.find((q) => q.id === 'pyq-p1-01')!;
    mockSearchParams = new URLSearchParams(`id=${pyq.id}`);

    const baseNow = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNow);

    renderDrill();

    await waitFor(() => {
      expect(screen.getByText(pyq.title)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Start 18:00/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Pause/i })).toBeInTheDocument();
    });

    // Simulate phone sleeping 19 minutes and waking via visibilitychange.
    nowSpy.mockReturnValue(baseNow + 19 * 60_000);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Examiner Checklist/i }),
      ).toBeInTheDocument();
    });
    expect(
      within(screen.getByRole('status')).getByText('Time expired (18:00)'),
    ).toBeInTheDocument();
  });
});

describe('PyqAnalysisTab', () => {
  beforeEach(async () => {
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    await deleteDatabase();
  });

  it('renders Paper I-IV averages, subpart pattern counts, and ranked High-Priority queue', async () => {
    const p1a = KB_BUNDLE.pyqs.find((q) => q.paper === 'Paper I')!;
    const p2a = KB_BUNDLE.pyqs.find((q) => q.paper === 'Paper II')!;

    await pyqRepo.saveGradedAttempt({
      pyqId: p1a.id,
      subpartDrafts: {},
      checkedRubricIds: [],
      sectionScores: { a: 4, b: 4 },
      scoreAwarded: 8,
      elapsedSec: 950,
    });
    await pyqRepo.saveGradedAttempt({
      pyqId: p2a.id,
      subpartDrafts: {},
      checkedRubricIds: [],
      sectionScores: { a: 3, b: 3 },
      scoreAwarded: 6,
      elapsedSec: 1010,
    });
    await annotationsRepo.setPriority('pyq', p2a.id, 'high');

    const attempts = await pyqRepo.listAllAttempts();
    const annotations = await annotationsRepo.listAllAnnotations();

    const { container } = render(
      <PyqAnalysisTab
        pyqs={KB_BUNDLE.pyqs}
        attempts={attempts}
        annotations={annotations}
      />,
    );

    // Paper I-IV sections & averages.
    const papersRegion = screen.getByRole('region', {
      name: /Paper I-IV coverage and averages/i,
    });
    expect(within(papersRegion).getByText('Paper I')).toBeInTheDocument();
    expect(within(papersRegion).getByText('Paper II')).toBeInTheDocument();
    expect(within(papersRegion).getByText('Paper III')).toBeInTheDocument();
    expect(within(papersRegion).getByText('Paper IV')).toBeInTheDocument();
    expect(within(papersRegion).getByText('8 / 10')).toBeInTheDocument();
    expect(within(papersRegion).getByText('6 / 10')).toBeInTheDocument();

    const aggregateRegion = screen.getByRole('region', {
      name: /Projected theory aggregate/i,
    });
    expect(within(aggregateRegion).getByText(/200 \/ 400/)).toBeInTheDocument();
    expect(within(aggregateRegion).getByText(/280 \/ 400/)).toBeInTheDocument();

    // Subpart split pattern labels & counts.
    const patternsRegion = screen.getByRole('region', {
      name: /Subpart split distribution/i,
    });
    for (const pattern of ['5+5', '3+3+4', '2+4+4', '2+8'] as const) {
      expect(within(patternsRegion).getByText(pattern)).toBeInTheDocument();
    }

    // High-Priority queue places p2a first with a 1-tap practice link.
    const queue = screen.getByRole('region', {
      name: /High-Priority & High-Yield Revision Queue/i,
    });
    const firstLink = queue.querySelector('a');
    expect(firstLink).toHaveAttribute(
      'href',
      `/pyq/drill/?id=${encodeURIComponent(p2a.id)}`,
    );

    const text = container.textContent ?? '';
    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }
  });
});
