import { describe, expect, it } from 'vitest';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  parseYouTubeVideoId,
  scoreVideoQuiz,
} from './youtube';

describe('youtube domain helpers', () => {
  describe('parseYouTubeVideoId', () => {
    it('extracts valid 11-char IDs from bare IDs and all standard YouTube URL formats', () => {
      expect(parseYouTubeVideoId('wBtpyKK2GF4')).toBe('wBtpyKK2GF4');
      expect(parseYouTubeVideoId('  y0wrW-9_cH4  ')).toBe('y0wrW-9_cH4');
      expect(
        parseYouTubeVideoId('https://www.youtube.com/watch?v=h7J6T7svYp4'),
      ).toBe('h7J6T7svYp4');
      expect(
        parseYouTubeVideoId(
          'https://m.youtube.com/watch?feature=share&v=tSHbTdXr6qo&t=120s',
        ),
      ).toBe('tSHbTdXr6qo');
      expect(
        parseYouTubeVideoId('https://youtu.be/JOa7OyHZjNU?si=abc123&t=45'),
      ).toBe('JOa7OyHZjNU');
      expect(
        parseYouTubeVideoId('https://www.youtube.com/embed/wlftjXHdWKo?rel=0'),
      ).toBe('wlftjXHdWKo');
      expect(
        parseYouTubeVideoId(
          'https://www.youtube-nocookie.com/embed/3J1swiS7uJo?enablejsapi=1',
        ),
      ).toBe('3J1swiS7uJo');
      expect(
        parseYouTubeVideoId('https://www.youtube.com/shorts/CHi0p3Kd_9w'),
      ).toBe('CHi0p3Kd_9w');
      expect(
        parseYouTubeVideoId('https://www.youtube.com/live/gEVPSNcNR0Q?feature=share'),
      ).toBe('gEVPSNcNR0Q');
      expect(parseYouTubeVideoId('youtu.be/OnhMqSywhAM')).toBe('OnhMqSywhAM');
      expect(
        parseYouTubeVideoId('youtube.com/watch?v=lzvwsilHbLE'),
      ).toBe('lzvwsilHbLE');
    });

    it('rejects empty strings, malformed IDs, non-YouTube domains, and unsafe schemes', () => {
      expect(parseYouTubeVideoId('')).toBeNull();
      expect(parseYouTubeVideoId('   ')).toBeNull();
      expect(parseYouTubeVideoId('tooShort')).toBeNull();
      expect(parseYouTubeVideoId('wayTooLongVideoId123')).toBeNull();
      expect(parseYouTubeVideoId('bad!char$12')).toBeNull();
      expect(
        parseYouTubeVideoId('https://evil.example/watch?v=wBtpyKK2GF4'),
      ).toBeNull();
      expect(
        parseYouTubeVideoId('https://youtube.com.evil.com/watch?v=wBtpyKK2GF4'),
      ).toBeNull();
      expect(
        parseYouTubeVideoId('https://vimeo.com/12345678901'),
      ).toBeNull();
      expect(
        parseYouTubeVideoId('javascript:alert("wBtpyKK2GF4")'),
      ).toBeNull();
      expect(
        parseYouTubeVideoId('https://www.youtube.com/watch?v=short'),
      ).toBeNull();
    });
  });

  describe('URL builders', () => {
    it('builds privacy-enhanced embed, watch, and encoded search URLs', () => {
      expect(buildYouTubeEmbedUrl('wBtpyKK2GF4')).toBe(
        'https://www.youtube-nocookie.com/embed/wBtpyKK2GF4?enablejsapi=1&rel=0',
      );
      expect(buildYouTubeWatchUrl('wBtpyKK2GF4')).toBe(
        'https://www.youtube.com/watch?v=wBtpyKK2GF4',
      );
      expect(buildYouTubeSearchUrl('  MHCA 2017 capacity India  ')).toBe(
        'https://www.youtube.com/results?search_query=MHCA%202017%20capacity%20India',
      );
    });

    it('throws when passed an invalid video ID to embed or watch URL builders', () => {
      expect(() => buildYouTubeEmbedUrl('invalid')).toThrow();
      expect(() => buildYouTubeWatchUrl('bad/id?x=1')).toThrow();
    });
  });

  describe('scoreVideoQuiz', () => {
    const questions = [
      { id: 'q1', correctIndex: 0 },
      { id: 'q2', correctIndex: 2 },
      { id: 'q3', correctIndex: 1 },
    ];

    it('scores 3/3 (100%) and 2/3 (67%) as passed', () => {
      expect(scoreVideoQuiz(questions, { q1: 0, q2: 2, q3: 1 })).toEqual({
        correctCount: 3,
        totalCount: 3,
        percent: 100,
        passed: true,
      });

      expect(scoreVideoQuiz(questions, { q1: 0, q2: 2, q3: 0 })).toEqual({
        correctCount: 2,
        totalCount: 3,
        percent: 67,
        passed: true,
      });
    });

    it('scores 1/3 (33%), 0/3 (0%), unanswered, and empty question sets as not passed', () => {
      expect(scoreVideoQuiz(questions, { q1: 0, q2: 0, q3: 0 })).toEqual({
        correctCount: 1,
        totalCount: 3,
        percent: 33,
        passed: false,
      });

      expect(scoreVideoQuiz(questions, {})).toEqual({
        correctCount: 0,
        totalCount: 3,
        percent: 0,
        passed: false,
      });

      expect(scoreVideoQuiz([], { q1: 0 })).toEqual({
        correctCount: 0,
        totalCount: 0,
        percent: 0,
        passed: false,
      });
    });
  });
});
