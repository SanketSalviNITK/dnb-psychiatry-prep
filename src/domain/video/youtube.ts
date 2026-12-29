const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

const BARE_YOUTUBE_URL_PREFIX_REGEX =
  /^(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i;

function assertValidVideoId(videoId: string): string {
  const trimmed = videoId.trim();
  if (!YOUTUBE_ID_REGEX.test(trimmed)) {
    throw new Error(`Invalid YouTube video ID: "${videoId}"`);
  }
  return trimmed;
}

/**
 * Extracts a validated 11-character YouTube video ID from a bare ID or a
 * standard YouTube URL (watch, youtu.be, embed, nocookie, shorts, live).
 * Returns null for non-YouTube domains, unsafe schemes, or malformed IDs.
 */
export function parseYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  const candidate = BARE_YOUTUBE_URL_PREFIX_REGEX.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(hostname)) {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  let extracted: string | null = null;

  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    extracted = segments[0] ?? null;
  } else if (segments[0] === 'watch') {
    extracted = url.searchParams.get('v');
  } else if (
    segments[0] === 'embed' ||
    segments[0] === 'shorts' ||
    segments[0] === 'live'
  ) {
    extracted = segments[1] ?? null;
  } else if (url.searchParams.has('v')) {
    extracted = url.searchParams.get('v');
  }

  if (!extracted || !YOUTUBE_ID_REGEX.test(extracted)) {
    return null;
  }

  return extracted;
}

export function buildYouTubeEmbedUrl(videoId: string): string {
  const validId = assertValidVideoId(videoId);
  return `https://www.youtube-nocookie.com/embed/${validId}?enablejsapi=1&rel=0`;
}

export function buildYouTubeWatchUrl(videoId: string): string {
  const validId = assertValidVideoId(videoId);
  return `https://www.youtube.com/watch?v=${validId}`;
}

export function buildYouTubeSearchUrl(topicQuery: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(topicQuery.trim())}`;
}

export interface VideoQuizScoreResult {
  correctCount: number;
  totalCount: number;
  percent: number;
  passed: boolean;
}

export function scoreVideoQuiz(
  questions: Array<{ id: string; correctIndex: number }>,
  answers: Record<string, number>,
): VideoQuizScoreResult {
  const totalCount = questions.length;
  if (totalCount === 0) {
    return {
      correctCount: 0,
      totalCount: 0,
      percent: 0,
      passed: false,
    };
  }

  let correctCount = 0;
  for (const question of questions) {
    if (
      Object.prototype.hasOwnProperty.call(answers, question.id) &&
      answers[question.id] === question.correctIndex
    ) {
      correctCount += 1;
    }
  }

  const percent = Math.round((correctCount / totalCount) * 100);
  const passed = correctCount / totalCount >= 0.66;

  return {
    correctCount,
    totalCount,
    percent,
    passed,
  };
}
