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
import { closeDb, DB_NAME } from '@/storage/db';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';
import { wardRepo } from '@/storage/repositories/ward.repo';
import { WardCardsClient } from './WardCardsClient';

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
  usePathname: () => '/ward-cards/',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const BANNED_JARGON = [
  'Leitner',
  'SRS',
  'IndexedDB',
  'Outbox',
  'Sync Queue',
  'KB v1',
  'Noop',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'UNVERIFIED',
  'pending_sme_signoff',
  'sme_verified',
  'Deterministic',
  'bookmarkedFlag',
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

function renderClient() {
  return render(
    <ThemeProvider>
      <WardCardsClient />
    </ThemeProvider>,
  );
}

function assertNoBannedJargon(container: HTMLElement) {
  const text = container.textContent ?? '';
  for (const term of BANNED_JARGON) {
    expect(text).not.toContain(term);
  }
}

describe('WardCardsClient', () => {
  beforeEach(async () => {
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('renders category pills with exact counts, filters by category, and searches "Clozapine" with clinical tone styling and zero jargon', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: /^All \(24\)$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /Psychopharmacology & Emergencies \(10\)/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Rating Scales \(7\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /ICD-11 vs DSM-5-TR \(7\)/i }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Rating Scales \(7\)/i }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Showing 7 of 24 cards/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^All \(24\)$/i }));
    const searchInput = screen.getByRole('searchbox', {
      name: /Search ward cards/i,
    });
    fireEvent.change(searchInput, { target: { value: 'Clozapine' } });

    await waitFor(() => {
      expect(screen.getByText(/Showing 3 of 24 cards/i)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).toBeInTheDocument();
    });

    const card = screen
      .getByRole('heading', { name: /Clozapine ANC & Safety Monitoring/i })
      .closest('article');
    expect(card).not.toBeNull();
    const scoped = within(card!);

    // Critical clinical threshold uses crimson; caution uses amber; calm uses primary.
    const criticalRow = scoped
      .getByText(/Critical \/ Red ANC/i)
      .closest('div[data-tone]');
    expect(criticalRow).toHaveAttribute('data-tone', 'critical');
    expect(criticalRow?.className ?? '').toContain('--crimson');

    const cautionRow = scoped
      .getByText(/Moderate \/ Amber ANC/i)
      .closest('div[data-tone]');
    expect(cautionRow).toHaveAttribute('data-tone', 'caution');
    expect(cautionRow?.className ?? '').toContain('--amber');

    const calmRow = scoped
      .getByText(/Normal \/ Green ANC/i)
      .closest('div[data-tone]');
    expect(calmRow).toHaveAttribute('data-tone', 'calm');
    expect(calmRow?.className ?? '').toContain('--primary');

    expect(scoped.getByText(/Updated 2026-12/i)).toBeInTheDocument();
    expect(
      scoped.getByText(/Study draft — review with faculty/i),
    ).toBeInTheDocument();
    expect(scoped.getByText(/60-Second Summary/i)).toBeInTheDocument();
    expect(scoped.getByText(/Tips to Remember/i)).toBeInTheDocument();

    assertNoBannedJargon(container);
  }, 15000);

  it('toggles numeric bookmark state and filters by Bookmarked', async () => {
    renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Lithium Levels & Toxicity/i }),
      ).toBeInTheDocument();
    });

    const bookmarkBtn = screen.getByRole('button', {
      name: /Bookmark Lithium Levels & Toxicity/i,
    });
    expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(bookmarkBtn);

    await waitFor(async () => {
      const states = await wardRepo.getCardStateMap();
      expect(states['ward-lithium']?.bookmarkedFlag).toBe(1);
      expect(
        screen.getByRole('button', {
          name: /Remove bookmark for Lithium Levels & Toxicity/i,
        }),
      ).toHaveAttribute('aria-pressed', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: /^Bookmarked$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Showing 1 of 24 cards/i)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: /Lithium Levels & Toxicity/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).not.toBeInTheDocument();
    });
  }, 15000);

  it('integrates PriorityPicker (High Priority filter) and HighlightableBlock (My Highlights filter)', async () => {
    renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).toBeInTheDocument();
    });

    const clozapineCard = screen
      .getByRole('heading', { name: /Clozapine ANC & Safety Monitoring/i })
      .closest('article')!;
    const lithiumCard = screen
      .getByRole('heading', { name: /Lithium Levels & Toxicity/i })
      .closest('article')!;

    // Mark Clozapine as High Priority
    fireEvent.click(
      within(clozapineCard).getByRole('button', { name: /^High$/i }),
    );
    await waitFor(() => {
      expect(
        within(clozapineCard).getByRole('button', { name: /^High$/i }),
      ).toHaveAttribute('aria-pressed', 'true');
    });

    // Highlight first clinical pearl on Lithium
    const firstHighlightBtn = within(lithiumCard).getAllByRole('button', {
      name: /^Highlight$/i,
    })[0];
    fireEvent.click(firstHighlightBtn);
    await waitFor(() => {
      expect(
        within(lithiumCard).getByRole('button', { name: /Highlight · Sage/i }),
      ).toHaveAttribute('aria-pressed', 'true');
    });

    // Filter by High Priority -> only Clozapine
    fireEvent.click(screen.getByRole('button', { name: /^High Priority$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Showing 1 of 24 cards/i)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).toBeInTheDocument();
    });

    // Switch off High Priority, turn on My Highlights -> only Lithium
    fireEvent.click(screen.getByRole('button', { name: /^High Priority$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^My Highlights$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Showing 1 of 24 cards/i)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: /Lithium Levels & Toxicity/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', {
          name: /Clozapine ANC & Safety Monitoring/i,
        }),
      ).not.toBeInTheDocument();
    });
  }, 15000);

  it('runs calm Quick Review flow: Show Answer reveals details, Got It advances and persists state, zero jargon', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quick Review \(24 due\)/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Quick Review \(24 due\)/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Show Answer/i }),
      ).toBeInTheDocument();
    });

    const firstHeading = screen.getByRole('heading', { level: 2 }).textContent;
    expect(firstHeading).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Show Answer/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Review Again \(Tomorrow\)/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /^Got It$/i }),
      ).toBeInTheDocument();
    });

    assertNoBannedJargon(container);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Got It$/i }));
    });

    await waitFor(async () => {
      expect(
        screen.getByRole('button', { name: /Quick Review \(23 due\)/i }),
      ).toBeInTheDocument();
      const states = await wardRepo.getCardStateMap();
      const reviewedIds = Object.keys(states).filter(
        (id) => states[id].lastReviewedAt !== null,
      );
      expect(reviewedIds).toHaveLength(1);
      expect(states[reviewedIds[0]].leitnerBox).toBe(2);
      expect(screen.getByRole('heading', { level: 2 }).textContent).not.toBe(
        firstHeading,
      );
    });

    // Also test Review Again (Tomorrow) on the second card
    fireEvent.click(screen.getByRole('button', { name: /Show Answer/i }));
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Review Again \(Tomorrow\)/i }),
      );
    });

    await waitFor(async () => {
      expect(
        screen.getByRole('button', { name: /Quick Review \(22 due\)/i }),
      ).toBeInTheDocument();
      const states = await wardRepo.getCardStateMap();
      const againCard = Object.values(states).find(
        (s) => s.leitnerBox === 1 && s.lastReviewedAt !== null,
      );
      expect(againCard).toBeDefined();
    });

    assertNoBannedJargon(container);
  }, 15000);
});
