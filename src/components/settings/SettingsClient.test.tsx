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
import { exportUserDataJson } from '@/storage/backup';
import { hydrateKnowledgeBase } from '@/storage/kb-hydrator';
import { profileRepo } from '@/storage/repositories/profile.repo';
import { wardRepo } from '@/storage/repositories/ward.repo';
import { SettingsClient } from './SettingsClient';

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
  usePathname: () => '/settings/',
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
  'Noop adapter',
  'Noop',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'INFERRED',
  'UNVERIFIED',
  'pending_sme_signoff',
  'sme_verified',
  'Deterministic',
  'schemaVersion',
  'syncStatus',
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
      <SettingsClient />
    </ThemeProvider>,
  );
}

function assertNoBannedJargon(container: HTMLElement) {
  const text = container.textContent ?? '';
  for (const term of BANNED_JARGON) {
    expect(text).not.toContain(term);
  }
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('SettingsClient', () => {
  beforeEach(async () => {
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
    await profileRepo.saveProfile({
      track: '3yr_primary',
      joiningDateIso: '2025-07-01',
      targetSession: 'December',
      themePreference: 'light',
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('shows calm About & Content Sources summary, disclaimer footer, and zero tech jargon', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(screen.getByText(/3-Year Primary DNB/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Study Pack Updated: Dec 2026 · 84 Study Items/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/December 2026/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Starter draft — please verify clinical & exam details with faculty and current NBEMS guidelines/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /For DNB Psychiatry exam preparation only — not clinical decision support or legal advice/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Saved on this device/i).length).toBeGreaterThanOrEqual(
      1,
    );

    assertNoBannedJargon(container);
  });

  it('edits residency track & goals and switches theme via ThemeProvider', async () => {
    renderClient();

    const editBtn = await screen.findByRole(
      'button',
      { name: /Edit Track & Goals/i },
      { timeout: 5000 },
    );

    await act(async () => {
      fireEvent.click(editBtn);
    });
    await waitFor(() => {
      expect(
        screen.getByRole('radio', { name: /2-Year Secondary DNB/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole('radio', { name: /2-Year Secondary DNB/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /^June$/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    });

    await waitFor(async () => {
      const updated = await profileRepo.getProfile();
      expect(updated?.track).toBe('2yr_pdcet');
      expect(updated?.targetSession).toBe('June');
      expect(
        screen.getByText(/Track and goals saved on this device/i),
      ).toBeInTheDocument();
    });

    const displaySection = screen.getByRole('region', {
      name: /Display and comfort/i,
    });
    fireEvent.click(
      within(displaySection).getByRole('button', { name: /Night Duty/i }),
    );
    await waitFor(async () => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      const updated = await profileRepo.getProfile();
      expect(updated?.themePreference).toBe('dark');
    });
  });

  it('exports a valid JSON backup file and shows gentle confirmation', async () => {
    await wardRepo.toggleBookmark('ward-clozapine');

    let capturedBlob: Blob | null = null;
    const origCreateObjectURL = Object.getOwnPropertyDescriptor(
      URL,
      'createObjectURL',
    );
    const origRevokeObjectURL = Object.getOwnPropertyDescriptor(
      URL,
      'revokeObjectURL',
    );
    const createObjectUrlMock = vi.fn((obj: Blob | MediaSource) => {
      if (obj instanceof Blob) capturedBlob = obj;
      return 'blob:mock-backup-url';
    });
    const revokeObjectUrlMock = vi.fn();

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      renderClient();

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /Download Backup \(JSON\)/i }),
        ).toBeInTheDocument();
      });

      fireEvent.click(
        screen.getByRole('button', { name: /Download Backup \(JSON\)/i }),
      );

      await waitFor(() => {
        expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
        expect(anchorClickSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectUrlMock).toHaveBeenCalledWith(
          'blob:mock-backup-url',
        );
        expect(
          screen.getByText(
            /Backup downloaded: dnb-psych-backup-\d{4}-\d{2}-\d{2}\.json/i,
          ),
        ).toBeInTheDocument();
      });

      expect(capturedBlob).not.toBeNull();
      const raw = await readBlobText(capturedBlob!);
      const parsed = JSON.parse(raw);
      expect(parsed.profile.track).toBe('3yr_primary');
      expect(parsed.wardCardStates).toHaveLength(1);
      expect(parsed.wardCardStates[0].cardId).toBe('ward-clozapine');
      expect(parsed.wardCardStates[0].bookmarkedFlag).toBe(1);
    } finally {
      if (origCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', origCreateObjectURL);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (origRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectURL);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    }
  });

  it('shows plain inline validation error on malformed JSON import without wiping existing profile', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(screen.getByText(/Backup & Restore/i)).toBeInTheDocument();
    });

    // Test paste-JSON malformed input
    fireEvent.click(
      screen.getByRole('button', { name: /Paste backup text instead/i }),
    );
    const textarea = screen.getByLabelText(/Paste backup JSON/i);
    fireEvent.change(textarea, { target: { value: '{ not valid json' } });
    fireEvent.click(
      screen.getByRole('button', { name: /Restore Pasted Backup/i }),
    );

    await waitFor(async () => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /couldn't be restored/i,
      );
      const profile = await profileRepo.getProfile();
      expect(profile?.track).toBe('3yr_primary');
    });

    assertNoBannedJargon(container);
  });

  it('requires explicit inline confirmation before replacing current data from backup', async () => {
    const validBackup = await exportUserDataJson();
    await profileRepo.saveProfile({ track: 'practical_repeater' });

    renderClient();

    await waitFor(() => {
      expect(screen.getByText(/Practical-Only Repeater/i)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('radio', { name: /Replace current data/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Paste backup text instead/i }),
    );
    fireEvent.change(screen.getByLabelText(/Paste backup JSON/i), {
      target: { value: validBackup },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Restore Pasted Backup/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Yes, Replace Current Data/i }),
      ).toBeInTheDocument();
    });

    // Profile must NOT have been replaced before explicit confirmation.
    expect((await profileRepo.getProfile())?.track).toBe('practical_repeater');

    // Cancel leaves current data intact.
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Yes, Replace Current Data/i }),
      ).not.toBeInTheDocument();
    });
    expect((await profileRepo.getProfile())?.track).toBe('practical_repeater');

    // Now confirm replacement.
    fireEvent.click(
      screen.getByRole('button', { name: /Restore Pasted Backup/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Yes, Replace Current Data/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Yes, Replace Current Data/i }),
    );

    await waitFor(async () => {
      expect(screen.getByText(/Backup restored/i)).toBeInTheDocument();
      const restored = await profileRepo.getProfile();
      expect(restored?.track).toBe('3yr_primary');
    });
  });

  it('requires two-step inline confirmation (amber/neutral, no crimson) before clearing all progress', async () => {
    const { container } = renderClient();

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Clear All Progress/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Clear All Progress/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Yes, Clear Everything/i }),
      ).toBeInTheDocument();
    });

    // Ensure no crimson styling is used anywhere in Settings confirmation.
    expect(container.innerHTML).not.toContain('--crimson');

    // Cancel preserves profile.
    fireEvent.click(screen.getByRole('button', { name: /Keep My Data/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Yes, Clear Everything/i }),
      ).not.toBeInTheDocument();
    });
    expect(await profileRepo.getProfile()).not.toBeNull();

    // Confirm clears all user data while leaving KB intact.
    fireEvent.click(
      screen.getByRole('button', { name: /Clear All Progress/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Yes, Clear Everything/i }),
      ).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Yes, Clear Everything/i }),
      );
    });

    await waitFor(async () => {
      expect(
        screen.getByText(/All progress on this device has been cleared/i),
      ).toBeInTheDocument();
      expect(await profileRepo.getProfile()).toBeNull();
      expect(await wardRepo.listCards()).toHaveLength(24);
    });

    assertNoBannedJargon(container);
  });
});
