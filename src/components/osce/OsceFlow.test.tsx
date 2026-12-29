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
import { buildOsceSegment } from '@/domain/timer/clock';
import { closeDb, DB_NAME, getDb } from '@/storage/db';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';
import { osceRepo } from '@/storage/repositories/osce.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';
import { OsceLauncherClient } from './OsceLauncherClient';
import { OsceSessionClient } from './OsceSessionClient';
import { StimulusRenderer } from './StimulusRenderer';

let mockSearchParams = new URLSearchParams();
const mockPush = vi.fn();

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
  usePathname: () => '/osce/',
  useRouter: () => ({
    push: mockPush,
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

function renderLauncher() {
  return render(
    <ThemeProvider>
      <OsceLauncherClient />
    </ThemeProvider>,
  );
}

function renderSession() {
  return render(
    <ThemeProvider>
      <OsceSessionClient />
    </ThemeProvider>,
  );
}

describe('OsceLauncherClient', () => {
  beforeEach(async () => {
    mockSearchParams = new URLSearchParams();
    mockPush.mockReset();
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('defaults Mini-Circuit to All 5 Buckets (5 mixed stations, 20 min, 25 marks) and caps cleanly to 4 stations when narrowed to a single bucket', async () => {
    const { container } = renderLauncher();

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Start 5-Station Circuit \(20 min\)/i,
        }),
      ).toBeInTheDocument();
    });

    // Default mini-circuit summary shows 5 stations · 20 min · 25 marks.
    expect(
      screen.getByText(/5 stations · 20 min · 25 marks/i),
    ).toBeInTheDocument();

    // Narrow multi-bucket checkboxes to a single bucket: Labs & Monitoring (4 seeded stations).
    fireEvent.click(screen.getByRole('checkbox', { name: /Psychopathology/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Rating Scales/i }));
    fireEvent.click(
      screen.getByRole('checkbox', { name: /Pharmacology & ECT/i }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', { name: /Laws & Communication/i }),
    );

    expect(
      screen.getByText(/4 stations · 16 min · 20 marks/i),
    ).toBeInTheDocument();

    const launchBtn = screen.getByRole('button', {
      name: /Start 4-Station Drill \(16 min\)/i,
    });
    expect(launchBtn).toBeEnabled();

    // Ensure zero banned jargon on launcher.
    const text = container.textContent ?? '';
    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }

    // Launch creates a maxScore: 20 session with 4 Labs & Monitoring stations and starts timer.
    await act(async () => {
      fireEvent.click(launchBtn);
    });

    await waitFor(async () => {
      const sessions = await osceRepo.listSessions();
      expect(sessions).toHaveLength(1);
      const created = sessions[0];
      expect(created.mode).toBe('mini_circuit_5');
      expect(created.stationIds).toHaveLength(4);
      expect(created.maxScore).toBe(20);
      expect(created.status).toBe('in_progress');
      expect(created.currentIndex).toBe(0);

      const stationRecords = await osceRepo.getStationsByIds(created.stationIds);
      expect(
        stationRecords.every((s) => s.bucket === 'investigations_monitoring'),
      ).toBe(true);

      const activeTimer = await timerRepo.getTimer(created.id);
      expect(activeTimer?.kind).toBe('osce_4m');
      expect(activeTimer?.startedAtMs).not.toBeNull();
      expect(activeTimer?.segments[0]?.id).toBe(created.stationIds[0]);

      expect(mockPush).toHaveBeenCalledWith(
        `/osce/session/?runId=${encodeURIComponent(created.id)}`,
      );
    });
  });

  it('creates a 5-mixed-station Mini-Circuit (1 per bucket) when launching with default All 5 Buckets', async () => {
    renderLauncher();

    const launchBtn = await screen.findByRole('button', {
      name: /Start 5-Station Circuit \(20 min\)/i,
    });

    await act(async () => {
      fireEvent.click(launchBtn);
    });

    await waitFor(async () => {
      const sessions = await osceRepo.listSessions();
      expect(sessions).toHaveLength(1);
      const created = sessions[0];
      expect(created.stationIds).toHaveLength(5);
      expect(created.maxScore).toBe(25);

      const selectedStations = await osceRepo.getStationsByIds(
        created.stationIds,
      );
      const uniqueBuckets = new Set(selectedStations.map((s) => s.bucket));
      expect(uniqueBuckets.size).toBe(5);
    });
  });

  it('shows Resume In-Progress Circuit banner and past completed sessions with >=50% pass cue', async () => {
    const active = await osceRepo.saveSession({
      mode: 'mini_circuit_5',
      stationIds: ['osce-psy-01', 'osce-inv-01'],
      currentIndex: 1,
      status: 'in_progress',
      attemptsByStationId: {
        'osce-psy-01': {
          stationId: 'osce-psy-01',
          checkedRubricIds: ['psy01-r1', 'psy01-r2', 'psy01-r3'],
          scoreAwarded: 3,
          elapsedSec: 210,
        },
      },
      totalScore: 3,
      maxScore: 10,
    });

    await osceRepo.saveSession({
      mode: 'sprint_1',
      stationIds: ['osce-inv-02'],
      currentIndex: 0,
      status: 'completed',
      attemptsByStationId: {
        'osce-inv-02': {
          stationId: 'osce-inv-02',
          checkedRubricIds: ['inv02-r1', 'inv02-r2', 'inv02-r3'],
          scoreAwarded: 3,
          elapsedSec: 185,
        },
      },
      totalScore: 3,
      maxScore: 5,
    });

    renderLauncher();

    await waitFor(() => {
      expect(
        screen.getByRole('link', { name: /Resume Circuit/i }),
      ).toHaveAttribute(
        'href',
        `/osce/session/?runId=${encodeURIComponent(active.id)}`,
      );
    });

    expect(screen.getByText(/3 \/ 5/)).toBeInTheDocument();
    expect(screen.getByText(/60%/)).toBeInTheDocument();
    expect(screen.getByText(/Pass \(>=50%\)/i)).toBeInTheDocument();
  });
});

describe('OsceSessionClient', () => {
  beforeEach(async () => {
    mockSearchParams = new URLSearchParams();
    mockPush.mockReset();
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('renders calm Session not found recovery view when ?runId= is missing', async () => {
    mockSearchParams = new URLSearchParams();
    renderSession();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Session not found/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('link', { name: /OSCE Simulator/i }),
    ).toHaveAttribute('href', '/osce/');
  });

  it('renders calm Session not found recovery view when ?runId= is invalid', async () => {
    mockSearchParams = new URLSearchParams('runId=does-not-exist');
    renderSession();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Session not found/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('link', { name: /OSCE Simulator/i }),
    ).toHaveAttribute('href', '/osce/');
  });

  it('Review Focus #4: lands immediately on Station 1 rubric when anchor expired by 6 min, holds Station 2 until Save & Next Station, persists Station 1, starts Station 2 cleanly at 04:00, and completes into circuit summary', async () => {
    const station1 = KB_BUNDLE.osceStations.find(
      (s) => s.id === 'osce-inv-01',
    )!;
    const station2 = KB_BUNDLE.osceStations.find(
      (s) => s.id === 'osce-psy-01',
    )!;

    const session = await osceRepo.saveSession({
      mode: 'mini_circuit_5',
      stationIds: [station1.id, station2.id],
      currentIndex: 0,
      status: 'in_progress',
      attemptsByStationId: {},
      totalScore: 0,
      maxScore: 10,
    });

    // Anchor expired 6 minutes ago (> 240s duration).
    await timerRepo.saveTimer({
      sessionId: session.id,
      kind: 'osce_4m',
      startedAtMs: Date.now() - 6 * 60_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: buildOsceSegment(
        station1.id,
        station1.title,
        station1.durationSec,
      ),
    });

    mockSearchParams = new URLSearchParams(`runId=${session.id}`);
    const { container } = renderSession();

    // Immediately transitions to Station 1 Examiner Checklist with expired banner — MUST NOT skip to Station 2!
    await waitFor(() => {
      expect(
        within(screen.getByRole('status')).getByText('Time expired (04:00)'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: /Examiner Checklist/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Station 1 of 2/i)).toBeInTheDocument();
    expect(screen.getByText(station1.title)).toBeInTheDocument();
    expect(screen.queryByText(station2.title)).not.toBeInTheDocument();

    // Critical Safety badges are rendered on isCriticalSafetyPoint items with crimson tokens.
    const criticalBadges = screen.getAllByText('Critical Safety');
    expect(criticalBadges.length).toBeGreaterThanOrEqual(2);
    expect(criticalBadges[0].className).toContain('--crimson');

    // Collapsible 60-Second Summary & Tips to Remember.
    fireEvent.click(screen.getByRole('button', { name: /60-Second Summary/i }));
    expect(screen.getByText(station1.summary)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tips to Remember/i }));
    expect(screen.getByText(station1.memoryTips[0])).toBeInTheDocument();

    // Check 3 rubric items on Station 1 (leaving one Critical Safety item unchecked!).
    const r1 = station1.rubricItems.find((r) => r.order === 1)!;
    const r3 = station1.rubricItems.find((r) => r.order === 3)!;
    const r4 = station1.rubricItems.find((r) => r.order === 4)!;
    const missedCritical = station1.rubricItems.find((r) => r.order === 2)!;

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(r1.criterion), 'i'),
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(r3.criterion), 'i'),
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: new RegExp(escapeRegExp(r4.criterion), 'i'),
      }),
    );

    const scoreBadges = screen.getAllByText(/Station Score:\s*3\s*\/\s*5/i);
    expect(scoreBadges.length).toBeGreaterThanOrEqual(1);

    // Zero banned jargon anywhere on rubric view.
    for (const term of BANNED_JARGON) {
      expect(container.textContent ?? '').not.toContain(term);
    }

    // Advance to Station 2 via Save & Next Station (04:00).
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Save & Next Station/i }),
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Station 2 of 2/i)).toBeInTheDocument();
      expect(screen.getByText(station2.title)).toBeInTheDocument();
    });

    // Verify Station 2 started cleanly with fresh 04:00 wall-clock anchor.
    await waitFor(async () => {
      const savedSession = await osceRepo.getSession(session.id);
      expect(savedSession?.currentIndex).toBe(1);
      expect(savedSession?.status).toBe('in_progress');
      expect(savedSession?.attemptsByStationId[station1.id]?.scoreAwarded).toBe(
        3,
      );
      expect(savedSession?.attemptsByStationId[station1.id]?.expired).toBe(
        true,
      );
      expect(savedSession?.totalScore).toBe(3);

      const activeTimer = await timerRepo.getTimer(session.id);
      expect(activeTimer?.segments[0]?.id).toBe(station2.id);
      expect(activeTimer?.segments[0]?.durationMs).toBe(240_000);
      expect(activeTimer?.pausedAtMs).toBeNull();
      expect(Date.now() - (activeTimer?.startedAtMs ?? 0)).toBeLessThan(5_000);

      const db = await getDb();
      const outbox = await db.getAll('sync_outbox');
      expect(
        outbox.filter(
          (item) =>
            item.entityType === 'osce_session' && item.entityId === session.id,
        ),
      ).toHaveLength(1);
    });

    expect(screen.getByText(/04:00|03:59/)).toBeInTheDocument();

    // Complete Station 2 -> rubric -> Save & View Results.
    fireEvent.click(
      screen.getByRole('button', { name: /Finish & Open Checklist/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Examiner Checklist/i }),
      ).toBeInTheDocument();
    });

    // Check 3 items on Station 2 -> total 6 / 10 (60%, pass).
    for (const order of [1, 3, 4]) {
      const item = station2.rubricItems.find((r) => r.order === order)!;
      fireEvent.click(
        screen.getByRole('checkbox', {
          name: new RegExp(escapeRegExp(item.criterion), 'i'),
        }),
      );
    }

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Save & View Results/i }),
      );
    });

    await waitFor(async () => {
      expect(
        screen.getByRole('heading', { name: /Circuit Summary/i }),
      ).toBeInTheDocument();
      const finalSession = await osceRepo.getSession(session.id);
      expect(finalSession?.status).toBe('completed');
      expect(finalSession?.totalScore).toBe(6);
      expect(await timerRepo.getTimer(session.id)).toBeNull();
    });

    expect(screen.getByText(/6\s*\/\s*10/)).toBeInTheDocument();
    expect(screen.getAllByText(/60%/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/no grace marks/i)).toBeInTheDocument();

    const breakdownRegion = screen.getByRole('region', {
      name: /Section-wise bucket breakdown/i,
    });
    expect(
      within(breakdownRegion).getByText(/Labs & Monitoring/i),
    ).toBeInTheDocument();
    expect(
      within(breakdownRegion).getByText(/Psychopathology/i),
    ).toBeInTheDocument();

    const safetyRegion = screen.getByRole('region', {
      name: /Missed critical safety alerts/i,
    });
    expect(
      within(safetyRegion).getByText(missedCritical.criterion),
    ).toBeInTheDocument();

    for (const term of BANNED_JARGON) {
      expect(container.textContent ?? '').not.toContain(term);
    }
  });

  it('shows amber aria-live="polite" timer warning when <=30s remain', async () => {
    const station = KB_BUNDLE.osceStations.find((s) => s.id === 'osce-psy-02')!;
    const session = await osceRepo.saveSession({
      mode: 'sprint_1',
      stationIds: [station.id],
      currentIndex: 0,
      status: 'in_progress',
      attemptsByStationId: {},
      totalScore: 0,
      maxScore: 5,
    });

    // 25 seconds left (215s elapsed out of 240s).
    await timerRepo.saveTimer({
      sessionId: session.id,
      kind: 'osce_4m',
      startedAtMs: Date.now() - 215_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: buildOsceSegment(station.id, station.title, station.durationSec),
    });

    mockSearchParams = new URLSearchParams(`runId=${session.id}`);
    renderSession();

    await waitFor(() => {
      const countdown = screen.getByLabelText(/Station countdown timer/i);
      expect(countdown).toHaveAttribute('aria-live', 'polite');
      expect(countdown.className).toContain('--amber');
      expect(countdown.textContent).toMatch(/00:2[0-5]/);
    });
  });
});

describe('StimulusRenderer', () => {
  it('renders lab_panel with crimson strictly on critical flag and all 5 schematic SVGs cleanly', () => {
    const { container, rerender } = render(
      <StimulusRenderer
        stimulus={{
          kind: 'lab_panel',
          title: 'Week 10 Clozapine CBC',
          rows: [
            {
              analyte: 'Total WBC',
              value: '3,100 /uL',
              referenceRange: '4,000–11,000 /uL',
              flag: 'low',
            },
            {
              analyte: 'ANC',
              value: '1,150 /uL',
              referenceRange: '>=1,500 /uL',
              flag: 'critical',
            },
          ],
        }}
      />,
    );

    const criticalBadge = screen.getByText('Critical');
    expect(criticalBadge.className).toContain('--crimson');
    const lowBadge = screen.getByText('Low');
    expect(lowBadge.className).not.toContain('--crimson');
    expect(lowBadge.className).toContain('--amber');

    const schematicIds = [
      'clozapine_anc',
      'ect_setup',
      'lithium_range',
      'mhca_admission',
      'neuro_pathway',
    ] as const;

    for (const schematicId of schematicIds) {
      rerender(
        <StimulusRenderer
          stimulus={{
            kind: 'schematic',
            schematicId,
            caption: `Caption for ${schematicId}`,
            attribution: 'Original vector schematic.',
          }}
        />,
      );
      expect(screen.getByText(`Caption for ${schematicId}`)).toBeInTheDocument();
      expect(container.querySelector('svg')).not.toBeNull();
      if (schematicId === 'ect_setup') {
        expect(container.textContent).toContain('EEG · ECG');
        expect(container.textContent).toContain('SpO2 · EtCO2');
        expect(container.textContent).toContain('O2 · Suction');
        expect(container.textContent).toContain('IV lorazepam');
      }
    }
  });
});
