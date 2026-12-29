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
import { videoRepo } from '@/storage/repositories/video.repo';
import { SuggestedVideosSection } from './SuggestedVideosSection';
import { VideoLessonCard } from './VideoLessonCard';
import { VideosLibraryClient } from './VideosLibraryClient';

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
  usePathname: () => '/videos/',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const BANNED_JARGON = [
  'IndexedDB',
  'Outbox',
  'Sync Queue',
  'KB v2',
  'VERIFIED_PRIMARY',
  'VERIFIED_SECONDARY',
  'pending_sme_signoff',
  'YouTube IFrame API',
  'oEmbed',
  'Deterministic',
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

function assertNoBannedJargon(container: HTMLElement) {
  const text = container.textContent ?? '';
  for (const term of BANNED_JARGON) {
    expect(text).not.toContain(term);
  }
}

function setOnlineStatus(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('Video Companion UI components', () => {
  beforeEach(async () => {
    setOnlineStatus(true);
    await deleteDatabase();
    await hydrateKnowledgeBase(KB_BUNDLE);
  });

  afterEach(async () => {
    setOnlineStatus(true);
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('VideoLessonCard locks quiz initially, lazy-mounts YouTube embed only on Watch Video, unlocks on "I finished watching — Unlock Questions", scores calmly without crimson, and persists quiz result', async () => {
    const mhcaVideo = KB_BUNDLE.videos.find((v) => v.id === 'vid-mhca-nimhans')!;
    const onProgressChange = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <VideoLessonCard
          video={mhcaVideo}
          onProgressChange={onProgressChange}
        />
      </ThemeProvider>,
    );

    // Never auto-loads YouTube iframe before clicking Watch Video.
    expect(container.querySelector('iframe')).toBeNull();
    expect(
      screen.getByText(/Finish watching this video to unlock/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(mhcaVideo.quiz[0].prompt),
    ).not.toBeInTheDocument();

    // Tapping Watch Video mounts privacy-enhanced youtube-nocookie iframe.
    fireEvent.click(screen.getByRole('button', { name: /Watch Video/i }));
    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toContain(
      `https://www.youtube-nocookie.com/embed/${mhcaVideo.youtubeId}`,
    );

    // Clicking "I finished watching — Unlock Questions" marks watched & unlocks all 3 questions.
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: /I finished watching — Unlock Questions/i,
        }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Check Your Understanding/i }),
      ).toBeInTheDocument();
    });
    for (const q of mhcaVideo.quiz) {
      expect(screen.getByText(q.prompt)).toBeInTheDocument();
    }

    // Select 1 wrong answer and 2 correct answers (passes at 2/3, wrong uses amber NOT crimson).
    fireEvent.click(
      screen.getByRole('radio', { name: mhcaVideo.quiz[0].options[0] }),
    );
    fireEvent.click(
      screen.getByRole('radio', {
        name: mhcaVideo.quiz[1].options[mhcaVideo.quiz[1].correctIndex],
      }),
    );
    fireEvent.click(
      screen.getByRole('radio', {
        name: mhcaVideo.quiz[2].options[mhcaVideo.quiz[2].correctIndex],
      }),
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Check Answers/i }));
    });

    await waitFor(async () => {
      const progressMap = await videoRepo.getProgressMap();
      const saved = progressMap[mhcaVideo.id];
      expect(saved?.watchedFlag).toBe(1);
      expect(saved?.quizAttemptsCount).toBe(1);
      expect(saved?.lastScore).toBe(2);
      expect(saved?.bestScore).toBe(2);
      expect(saved?.totalQuestions).toBe(3);
      expect(saved?.quizPassedFlag).toBe(1);
    });

    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(screen.getByText(/Quiz Done · Best 2 \/ 3/i)).toBeInTheDocument();
    for (const q of mhcaVideo.quiz) {
      expect(screen.getByText(q.explanation)).toBeInTheDocument();
    }

    // Wrong answer highlight uses amber/soft tokens — NEVER crimson for quiz misses.
    expect(container.innerHTML).not.toContain('--crimson');
    expect(container.innerHTML).toContain('--amber');
    expect(onProgressChange).toHaveBeenCalled();

    assertNoBannedJargon(container);
  });

  it('VideoLessonCard auto-unlocks quiz when embedded YouTube player signals video ended via postMessage', async () => {
    const mhcaVideo = KB_BUNDLE.videos.find((v) => v.id === 'vid-mhca-nimhans')!;

    const { container } = render(
      <ThemeProvider>
        <VideoLessonCard video={mhcaVideo} />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Watch Video/i }));
    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();

    // Simulate YouTube ENDED (playerState: 0) postMessage from the embedded iframe origin.
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.youtube-nocookie.com',
          source: iframe?.contentWindow ?? null,
          data: JSON.stringify({
            event: 'infoDelivery',
            info: { playerState: 0 },
          }),
        }),
      );
    });

    await waitFor(async () => {
      expect(
        screen.getByRole('heading', { name: /Check Your Understanding/i }),
      ).toBeInTheDocument();
      const map = await videoRepo.getProgressMap();
      expect(map[mhcaVideo.id]?.watchedFlag).toBe(1);
    });

    assertNoBannedJargon(container);
  });

  it('VideoLessonCard shows calm offline notice instead of iframe when offline and still unlocks questions offline', async () => {
    setOnlineStatus(false);
    const mhcaVideo = KB_BUNDLE.videos.find((v) => v.id === 'vid-mhca-nimhans')!;

    const { container } = render(
      <ThemeProvider>
        <VideoLessonCard video={mhcaVideo} />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Watch Video/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Connect to Wi-Fi to stream video/i),
      ).toBeInTheDocument();
    });
    expect(container.querySelector('iframe')).toBeNull();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Unlock Questions Offline/i }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Check Your Understanding/i }),
      ).toBeInTheDocument();
    });

    assertNoBannedJargon(container);
  });

  it('SuggestedVideosSection matches curated NIMHANS video, rejects non-YouTube URLs, saves custom youtu.be link, and unlocks takeaway note when marked watched', async () => {
    const { container } = render(
      <ThemeProvider>
        <SuggestedVideosSection
          entityType="mhca"
          entityId="mhca-sec-89"
          topicTitle="Supported Admission"
        />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/The Mental Healthcare Act, 2017/i),
      ).toBeInTheDocument();
    });

    const searchLink = screen.getByRole('link', {
      name: /Search YouTube for more/i,
    });
    expect(searchLink.getAttribute('href')).toContain(
      'https://www.youtube.com/results?search_query=',
    );

    // Reject invalid non-YouTube URL with plain inline feedback.
    const urlInput = screen.getByLabelText(/YouTube link or video ID/i);
    const titleInput = screen.getByLabelText(/Video title/i);
    fireEvent.change(urlInput, { target: { value: 'https://vimeo.com/123456' } });
    fireEvent.change(titleInput, { target: { value: 'Not YouTube' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Video Link/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/valid YouTube link/i);
    });
    expect(await videoRepo.listCustomVideos('mhca:mhca-sec-89')).toHaveLength(
      0,
    );

    // Accept valid youtu.be URL and persist it.
    fireEvent.change(urlInput, {
      target: { value: 'https://youtu.be/wBtpyKK2GF4?t=45' },
    });
    fireEvent.change(titleInput, {
      target: { value: 'Senior Resident Sec 89 Walkthrough' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Video Link/i }));
    });

    await waitFor(async () => {
      expect(
        screen.getByText('Senior Resident Sec 89 Walkthrough'),
      ).toBeInTheDocument();
      const saved = await videoRepo.listCustomVideos('mhca:mhca-sec-89');
      expect(saved).toHaveLength(1);
      expect(saved[0].youtubeId).toBe('wBtpyKK2GF4');
    });

    // Mark watched unlocks takeaway reflection textarea and saves note.
    const customCard = screen
      .getByText('Senior Resident Sec 89 Walkthrough')
      .closest('div[data-custom-video]') as HTMLElement;
    expect(customCard).not.toBeNull();

    await act(async () => {
      fireEvent.click(
        within(customCard).getByRole('button', {
          name: /Mark Watched & Add Note/i,
        }),
      );
    });

    await waitFor(() => {
      expect(
        within(customCard).getByLabelText(/Your Takeaway Note/i),
      ).toBeInTheDocument();
    });

    fireEvent.change(within(customCard).getByLabelText(/Your Takeaway Note/i), {
      target: { value: 'Notify MHRB promptly and verify dual assessment.' },
    });
    await act(async () => {
      fireEvent.click(
        within(customCard).getByRole('button', { name: /Save Note/i }),
      );
    });

    await waitFor(async () => {
      const saved = await videoRepo.listCustomVideos('mhca:mhca-sec-89');
      expect(saved[0].watchedFlag).toBe(1);
      expect(saved[0].reflectionNote).toBe(
        'Notify MHRB promptly and verify dual assessment.',
      );
      expect(
        within(customCard).getByText('Saved on this device'),
      ).toBeInTheDocument();
    });

    assertNoBannedJargon(container);
  });

  it('VideosLibraryClient lists all 15 curated lectures, filters by search and status (Quiz Done), and renders zero tech jargon', async () => {
    await videoRepo.markWatched('vid-mhca-nimhans');
    await videoRepo.saveQuizResult(
      'vid-mhca-nimhans',
      { q1: 1, q2: 2, q3: 1 },
      3,
      3,
    );

    const { container } = render(
      <ThemeProvider>
        <VideosLibraryClient />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Showing 15 of 15 videos/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/1 \/ 15 watched/i)).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 15 quizzes done/i)).toBeInTheDocument();

    // Filter by Quiz Done status -> shows only MHCA lecture.
    fireEvent.click(screen.getByRole('button', { name: /^Quiz Done/i }));
    await waitFor(() => {
      expect(screen.getByText(/Showing 1 of 15 videos/i)).toBeInTheDocument();
      expect(
        screen.getByText(/The Mental Healthcare Act, 2017/i),
      ).toBeInTheDocument();
    });

    // Reset to All and search for "Clozapine" or "Antipsychotics".
    fireEvent.click(screen.getByRole('button', { name: /^All \(15\)$/i }));
    fireEvent.change(screen.getByRole('searchbox', { name: /Search videos/i }), {
      target: { value: 'Antipsychotics' },
    });
    await waitFor(() => {
      expect(screen.getByText(/Showing 1 of 15 videos/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Antipsychotics Mnemonics/i),
      ).toBeInTheDocument();
    });

    // Ensure Add Custom Video form exists and zero banned jargon anywhere.
    expect(
      screen.getByRole('heading', { name: /Add Your Own YouTube Link/i }),
    ).toBeInTheDocument();
    assertNoBannedJargon(container);
  });
});
