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
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { legalRepo } from '@/storage/repositories/legal.repo';
import { MedicoLegalClient } from './MedicoLegalClient';

let mockSearchParams = new URLSearchParams();
const mockReplace = vi.fn();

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
  usePathname: () => '/medico-legal/',
  useRouter: () => ({
    push: vi.fn(),
    replace: mockReplace,
    prefetch: vi.fn(),
  }),
}));

const BANNED_JARGON = [
  'IndexedDB',
  'Deterministic',
  'Outbox',
  'KB v1',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'UNVERIFIED',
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

function renderClient() {
  return render(
    <ThemeProvider>
      <MedicoLegalClient />
    </ThemeProvider>,
  );
}

function assertNoBannedJargon(container: HTMLElement) {
  const text = container.textContent ?? '';
  for (const term of BANNED_JARGON) {
    expect(text).not.toContain(term);
  }
}

describe('MedicoLegalClient', () => {
  beforeEach(async () => {
    mockSearchParams = new URLSearchParams();
    mockReplace.mockReset();
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('filters Law Lookup by legacy code "IPC 84" and displays BNS 2023 Sec 22, Old: IPC 1860 · Section 84, and calm AuditStampBadge', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /Criminal Responsibility \(Insanity Defence\)/i,
        }),
      ).toBeInTheDocument();
    });

    // Shows plain-language labels for all 4 tabs.
    expect(screen.getByRole('tab', { name: /Law Lookup/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.getByRole('tab', { name: /MHCA 2017 Steps/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /IDEAS Calculator/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /IPS Guidelines/i }),
    ).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', {
      name: /Search Indian laws/i,
    });
    fireEvent.change(searchInput, { target: { value: 'IPC 84' } });

    await waitFor(() => {
      expect(
        screen.getByText(/Showing 1 of 8 law guides/i),
      ).toBeInTheDocument();
    });

    const card = screen
      .getByRole('heading', {
        name: /Criminal Responsibility \(Insanity Defence\)/i,
      })
      .closest('article');
    expect(card).not.toBeNull();
    const scoped = within(card!);

    expect(
      scoped.getAllByText(/BNS 2023 · Section 22/i).length,
    ).toBeGreaterThanOrEqual(2);
    expect(scoped.getByText(/Old: IPC 1860 · Section 84/i)).toBeInTheDocument();
    expect(scoped.getByText(/New Law \(2023\)/i)).toBeInTheDocument();
    expect(scoped.getByText(/Old Law/i)).toBeInTheDocument();
    expect(scoped.getByText(/Updated 2026-12/i)).toBeInTheDocument();
    expect(
      scoped.getByText(/Study draft — review with faculty/i),
    ).toBeInTheDocument();

    assertNoBannedJargon(container);
  });

  it('supports Priority / My Highlights filter in Law Lookup', async () => {
    await annotationsRepo.setPriority('statute', 'stat-bsa-39', 'high');
    renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Psychiatrist as Expert Witness/i }),
      ).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByLabelText(/Priority \/ My Highlights/i),
      { target: { value: 'high' } },
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Showing 1 of 8 law guides/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: /Psychiatrist as Expert Witness/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        name: /Criminal Responsibility \(Insanity Defence\)/i,
      }),
    ).not.toBeInTheDocument();
  });

  it('switches to MHCA 2017 Steps and renders all 6 flows including Sec 115 / BNS 226, If Yes / If No callouts, and crimson Prohibited callouts', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /MHCA 2017 Steps/i })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('tab', { name: /MHCA 2017 Steps/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /Attempted Suicide Care Flow \(MHCA Sec 115 \+ BNS Sec 226\)/i,
        }),
      ).toBeInTheDocument();
    });

    for (const flow of KB_BUNDLE.mhcaFlows) {
      expect(
        screen.getByRole('heading', { name: flow.title }),
      ).toBeInTheDocument();
    }

    expect(screen.getAllByText(/^If Yes$/i).length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByText(/^If No$/i).length).toBeGreaterThanOrEqual(4);

    // Prohibited callouts use crimson styling strictly for bans (e.g., Sec 95 unmodified ECT).
    const sec95Card = screen
      .getByRole('heading', {
        name: /Prohibited Treatments, Modified ECT & Minor ECT Approval/i,
      })
      .closest('article');
    expect(sec95Card).not.toBeNull();
    const prohibitedBox = within(sec95Card!).getByRole('region', {
      name: /Prohibited actions/i,
    });
    expect(prohibitedBox.className).toContain('--crimson');
    expect(prohibitedBox.textContent).toMatch(/unmodified ECT/i);
    expect(prohibitedBox.textContent).toMatch(/Chaining/i);
    expect(prohibitedBox.textContent).toMatch(/sterilization/i);

    assertNoBannedJargon(container);
  });

  it('transitions IDEAS Calculator live from Below 40% Benchmark (GDS = 6) to Meets >=40% Benchmark (GDS = 7) and saves/deletes a non-PHI study case via legalRepo', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /IDEAS Calculator/i })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('tab', { name: /IDEAS Calculator/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /IDEAS Disability Calculator/i }),
      ).toBeInTheDocument();
    });

    // Non-PHI reminder must be clearly visible.
    expect(
      screen.getByText(/Do not enter patient names/i),
    ).toBeInTheDocument();

    // Set duration >10 yrs while domains are all 0 -> TDS 0 => Global Score 0 (0%, Below 40% Benchmark).
    fireEvent.click(screen.getByRole('button', { name: />\s*10 yrs/i }));
    expect(screen.getByTestId('ideas-global-score')).toHaveTextContent('0');
    expect(screen.getByTestId('ideas-percent-band')).toHaveTextContent('0%');
    expect(screen.getByText(/Below 40% Benchmark/i)).toBeInTheDocument();

    // Now set Duration to 2-5 yrs (+2), Self-Care 1, Interpersonal 1, Communication 1, Work 1 => TDS 4 + DOI 2 = GDS 6.
    fireEvent.click(screen.getByRole('button', { name: /2–5 yrs/i }));
    fireEvent.click(
      within(screen.getByRole('group', { name: /Self-Care/i })).getByRole(
        'button',
        { name: /1 Mild/i },
      ),
    );
    fireEvent.click(
      within(
        screen.getByRole('group', { name: /Interpersonal Activities/i }),
      ).getByRole('button', { name: /1 Mild/i }),
    );
    fireEvent.click(
      within(
        screen.getByRole('group', { name: /Communication & Understanding/i }),
      ).getByRole('button', { name: /1 Mild/i }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Work$/i })).getByRole(
        'button',
        { name: /1 Mild/i },
      ),
    );

    expect(screen.getByTestId('ideas-domain-total')).toHaveTextContent('4');
    expect(screen.getByTestId('ideas-doi-score')).toHaveTextContent('2');
    expect(screen.getByTestId('ideas-global-score')).toHaveTextContent('6');
    expect(screen.getByTestId('ideas-percent-band')).toHaveTextContent('<40%');
    const belowBadge = screen.getByText(/Below 40% Benchmark/i);
    expect(belowBadge.closest('span.rounded-full')?.className ?? '').toContain(
      '--amber',
    );

    // Raise Work from 1 to 2 => TDS 5 + DOI 2 = GDS 7 (Meets >=40% RPWD Benchmark).
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Work$/i })).getByRole(
        'button',
        { name: /2 Moderate/i },
      ),
    );

    expect(screen.getByTestId('ideas-domain-total')).toHaveTextContent('5');
    expect(screen.getByTestId('ideas-global-score')).toHaveTextContent('7');
    expect(screen.getByTestId('ideas-percent-band')).toHaveTextContent('40%–70%');
    const meetsBadge = screen.getByText(/Meets ≥40% RPWD Benchmark/i);
    expect(meetsBadge.closest('span.rounded-full')?.className ?? '').toContain(
      '--primary',
    );

    // Save non-PHI study case via legalRepo.
    const caseInput = screen.getByPlaceholderText(
      /e\.g\. Long Case Practice #1 — Schizophrenia/i,
    );
    fireEvent.change(caseInput, {
      target: { value: 'Long Case Practice #1 — Schizophrenia' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Save Study Case/i }),
      );
    });

    await waitFor(async () => {
      const saved = await legalRepo.listIdeasAssessments();
      expect(saved).toHaveLength(1);
      expect(saved[0].caseLabel).toBe('Long Case Practice #1 — Schizophrenia');
      expect(saved[0].result.globalScore).toBe(7);
      expect(saved[0].result.meetsRpwdBenchmark).toBe(true);
    });

    expect(
      screen.getByText('Long Case Practice #1 — Schizophrenia'),
    ).toBeInTheDocument();

    assertNoBannedJargon(container);

    // Delete the saved study case.
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: /Delete Long Case Practice #1 — Schizophrenia/i,
        }),
      );
    });

    await waitFor(async () => {
      const savedAfter = await legalRepo.listIdeasAssessments();
      expect(savedAfter).toHaveLength(0);
      expect(
        screen.queryByText('Long Case Practice #1 — Schizophrenia'),
      ).not.toBeInTheDocument();
    });
  });

  it('opens IPS Guidelines directly from ?tab=cpg and renders all 6 briefs with highlightable monitoring tables', async () => {
    mockSearchParams = new URLSearchParams('tab=cpg');
    const { container } = renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /IPS 2025 CPG: Schizophrenia/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('tab', { name: /IPS Guidelines/i }),
    ).toHaveAttribute('aria-selected', 'true');

    for (const brief of KB_BUNDLE.ipsCpgs) {
      expect(
        screen.getByRole('heading', { name: brief.title }),
      ).toBeInTheDocument();
    }

    expect(screen.getAllByRole('button', { name: /Highlight/i }).length).toBeGreaterThanOrEqual(
      6,
    );
    expect(screen.getAllByText(/Updated 2026-12/i).length).toBe(6);

    await act(async () => {
      await Promise.resolve();
    });

    assertNoBannedJargon(container);
  });
});