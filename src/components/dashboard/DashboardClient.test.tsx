import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KB_BUNDLE } from '@/content/kb/bundle';
import { closeDb, DB_NAME } from '@/storage/db';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { profileRepo } from '@/storage/repositories/profile.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';
import { ThemeProvider } from '@/components/common/ThemeProvider';
import { DashboardClient } from './DashboardClient';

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
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/',
}));

const BANNED_JARGON = [
  'IndexedDB',
  'KB v1',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'Leitner SRS',
  'Deterministic',
  'Sync Queue',
  'Outbox',
  'Noop',
  'pending_sme_signoff',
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

function renderDashboard() {
  return render(
    <ThemeProvider>
      <DashboardClient />
    </ThemeProvider>,
  );
}

describe('DashboardClient', () => {
  beforeEach(async () => {
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('shows the inline onboarding gate on first visit and transitions to dashboard on submit', async () => {
    const { container } = renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('3-Year Primary DNB (Post-MBBS)'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Works Offline · Free')).toBeInTheDocument();

    // Selecting Practical-Only Repeater hides joining date and session selectors
    fireEvent.click(
      screen.getByRole('radio', { name: /Practical-Only Repeater/i }),
    );
    expect(screen.queryByLabelText(/Joining Date/i)).not.toBeInTheDocument();

    // Submitting saves profile and enters dashboard
    fireEvent.click(screen.getByRole('button', { name: /Start Studying/i }));

    await waitFor(async () => {
      const profile = await profileRepo.getProfile();
      expect(profile?.track).toBe('practical_repeater');
    });

    await waitFor(() => {
      expect(
        screen.getByText(/150 \/ 300/i),
      ).toBeInTheDocument();
    });

    const text = container.textContent ?? '';
    for (const term of BANNED_JARGON) {
      expect(text).not.toContain(term);
    }
  });

  it('orders 4-Min OSCE Practice first and highlights 150 / 300 target for Practical-Only Repeater', async () => {
    await profileRepo.saveProfile({
      track: 'practical_repeater',
      joiningDateIso: null,
      targetSession: null,
      themePreference: 'light',
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText(/150 \/ 300/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/no grace marks/i)).toBeInTheDocument();

    const osceHeading = screen.getByRole('heading', {
      name: '4-Min OSCE Practice',
    });
    const pyqHeading = screen.getByRole('heading', {
      name: 'PYQ 10-Mark Essays',
    });
    expect(
      osceHeading.compareDocumentPosition(pyqHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('renders Resume Active Session banner with live remaining time when an active timer exists', async () => {
    await profileRepo.saveProfile({
      track: '3yr_primary',
      joiningDateIso: '2026-01-15',
      targetSession: 'December',
      themePreference: 'light',
    });

    const nowMs = Date.now();
    await timerRepo.saveTimer({
      sessionId: 'osce-run-42',
      kind: 'osce_4m',
      startedAtMs: nowMs - 60_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: [
        {
          id: 'st-01',
          label: 'Clozapine ANC Check',
          durationMs: 240_000,
        },
      ],
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Resume Active Session')).toBeInTheDocument();
    });

    const resumeLink = screen.getByRole('link', { name: /Resume/i });
    expect(resumeLink).toHaveAttribute(
      'href',
      '/osce/session/?runId=osce-run-42',
    );
    expect(screen.getByText(/0[23]:\d{2}/)).toBeInTheDocument();
  });

  it('shows High-Priority & Highlights strip only when annotations exist', async () => {
    await profileRepo.saveProfile({
      track: '3yr_primary',
      joiningDateIso: '2026-01-15',
      targetSession: 'December',
      themePreference: 'light',
    });

    const firstPyq = KB_BUNDLE.pyqs[0];
    const firstStatute = KB_BUNDLE.statuteCards[0];
    const firstMhca = KB_BUNDLE.mhcaFlows[0];
    const firstCpg = KB_BUNDLE.ipsCpgs[0];
    const firstWard = KB_BUNDLE.wardCards[0];

    await annotationsRepo.toggleHighlight(
      'statute',
      firstStatute.id,
      'rule',
      'Crosswalk highlight.',
      'sage',
    );
    await annotationsRepo.setPriority('mhca', firstMhca.id, 'medium');
    await annotationsRepo.toggleHighlight(
      'cpg',
      firstCpg.id,
      'dose',
      'Monitoring note.',
      'amber',
    );
    await annotationsRepo.toggleHighlight(
      'ward',
      firstWard.id,
      'row',
      'Ward card cue.',
      'lavender',
    );
    await annotationsRepo.setPriority('pyq', firstPyq.id, 'high');

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'High-Priority & Highlights' }),
      ).toBeInTheDocument();
    });

    const strip = screen.getByRole('region', {
      name: 'High-priority and highlighted study items',
    });
    const stripLinks = Array.from(strip.querySelectorAll('a'));
    // High-priority item comes first, followed by medium, then highlight-only items.
    expect(stripLinks[0]).toHaveAttribute(
      'href',
      `/pyq/drill/?id=${encodeURIComponent(firstPyq.id)}`,
    );
    expect(stripLinks[1]).toHaveAttribute(
      'href',
      '/medico-legal/?tab=mhca',
    );
    expect(screen.getByText(firstPyq.title)).toBeInTheDocument();
    expect(
      stripLinks.some((a) => a.getAttribute('href') === '/medico-legal/?tab=crosswalk'),
    ).toBe(true);
    expect(
      stripLinks.some((a) => a.getAttribute('href') === '/medico-legal/?tab=cpg'),
    ).toBe(true);
    expect(
      stripLinks.some((a) => a.getAttribute('href') === '/ward-cards/'),
    ).toBe(true);
  });

  it('links AppShell navigation and Study Pillar cards to canonical routes', async () => {
    await profileRepo.saveProfile({
      track: '3yr_primary',
      joiningDateIso: '2026-01-15',
      targetSession: 'December',
      themePreference: 'light',
    });

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'PYQ 10-Mark Essays' }),
      ).toBeInTheDocument();
    });

    const sidebar = screen.getByRole('complementary', {
      name: 'Study navigation',
    });
    const expectedNav: Array<[string, string]> = [
      ['Home', '/'],
      ['PYQ Essays', '/pyq/'],
      ['4-Min OSCE', '/osce/'],
      ['Laws & IDEAS', '/medico-legal/'],
      ['Ward Cards', '/ward-cards/'],
      ['Videos', '/videos/'],
      ['Settings', '/settings/'],
    ];
    for (const [label, href] of expectedNav) {
      const link = Array.from(sidebar.querySelectorAll('a')).find(
        (el) => el.textContent?.trim() === label,
      );
      expect(link, `sidebar link "${label}"`).toHaveAttribute('href', href);
    }

    const mobileNav = screen.getByRole('navigation', {
      name: 'Primary study tabs',
    });
    const expectedMobileNav: Array<[string, string]> = [
      ['Home', '/'],
      ['Essays', '/pyq/'],
      ['OSCE', '/osce/'],
      ['Laws', '/medico-legal/'],
      ['Ward', '/ward-cards/'],
    ];
    for (const [label, href] of expectedMobileNav) {
      const link = Array.from(mobileNav.querySelectorAll('a')).find(
        (el) => el.textContent?.trim() === label,
      );
      expect(link, `mobile link "${label}"`).toHaveAttribute('href', href);
    }

    const pillars = screen.getByRole('region', { name: 'Study modules' });
    const expectedPillars: Array<[string, string]> = [
      ['PYQ 10-Mark Essays', '/pyq/'],
      ['4-Min OSCE Practice', '/osce/'],
      ['Indian Laws & IDEAS', '/medico-legal/'],
      ['Ward Quick-Cards', '/ward-cards/'],
    ];
    for (const [heading, href] of expectedPillars) {
      const anchor = screen
        .getByRole('heading', { name: heading })
        .closest('a');
      expect(pillars.contains(anchor)).toBe(true);
      expect(anchor).toHaveAttribute('href', href);
    }
  });
});
