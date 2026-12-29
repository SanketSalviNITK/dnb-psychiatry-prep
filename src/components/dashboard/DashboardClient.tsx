'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Clock,
  Layers,
  Play,
  Scale,
  Star,
  Video,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { useKbReady } from '@/components/common/KbBootProvider';
import { OnboardingClient } from '@/components/onboarding/OnboardingClient';
import {
  computeTrackMilestones,
  type ResidencyTrack,
  type TrackMilestone,
} from '@/domain/scoring/nbems';
import {
  computeTimerSnapshot,
  formatMmSs,
  type PersistedTimerAnchor,
} from '@/domain/timer/clock';
import type {
  OsceSessionRecord,
  PyqAttemptRecord,
  StudyAnnotationRecord,
  StudyEntityType,
  UserProfileRecord,
  WardCardStateRecord,
} from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { legalRepo } from '@/storage/repositories/legal.repo';
import { osceRepo } from '@/storage/repositories/osce.repo';
import { profileRepo } from '@/storage/repositories/profile.repo';
import { pyqRepo } from '@/storage/repositories/pyq.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';
import { videoRepo } from '@/storage/repositories/video.repo';
import { wardRepo } from '@/storage/repositories/ward.repo';

interface StudyPillarCard {
  key: 'pyq' | 'osce' | 'legal' | 'ward';
  title: string;
  description: string;
  href: string;
  meta: string;
  icon: typeof BookOpen;
}

interface HighlightItemView {
  key: string;
  entityType: StudyEntityType;
  title: string;
  href: string;
  priority: StudyAnnotationRecord['priority'];
  highlightCount: number;
  tipCount: number;
}

const TRACK_LABELS: Record<ResidencyTrack, string> = {
  '3yr_primary': '3-Year Primary DNB',
  '2yr_pdcet': '2-Year Secondary DNB',
  practical_repeater: 'Practical-Only Repeater',
};

const MILESTONE_STATUS_META: Record<
  TrackMilestone['status'],
  { label: string; className: string }
> = {
  overdue: {
    label: 'Past due',
    className:
      'border-[var(--crimson)]/30 bg-[var(--crimson-soft)] text-[var(--crimson)]',
  },
  due_soon: {
    label: 'Due soon',
    className:
      'border-[var(--amber)]/30 bg-[var(--amber-soft)] text-[var(--amber)]',
  },
  upcoming: {
    label: 'Upcoming',
    className:
      'border-[var(--primary)]/25 bg-[var(--primary-soft)] text-[var(--primary)]',
  },
  info: {
    label: 'Key stage',
    className:
      'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--muted)]',
  },
};

function formatDaysHint(daysRemaining: number | null): string | null {
  if (daysRemaining === null) return null;
  if (daysRemaining === 0) return 'Due today';
  if (daysRemaining > 0) return `${daysRemaining} days left`;
  return `${Math.abs(daysRemaining)} days past`;
}

function computeAverageEssayScore(attempts: PyqAttemptRecord[]): number | null {
  const latestGradedByPyq = new Map<string, number>();
  for (const attempt of attempts) {
    if (attempt.status === 'graded' && !latestGradedByPyq.has(attempt.pyqId)) {
      latestGradedByPyq.set(attempt.pyqId, attempt.scoreAwarded);
    }
  }
  const scores = Array.from(latestGradedByPyq.values());
  if (scores.length === 0) return null;
  const sum = scores.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / scores.length) * 10) / 10;
}

function computeAverageOsceScore(sessions: OsceSessionRecord[]): number | null {
  const scores: number[] = [];
  for (const session of sessions) {
    for (const attempt of Object.values(session.attemptsByStationId)) {
      if (Number.isFinite(attempt.scoreAwarded)) {
        scores.push(attempt.scoreAwarded);
      }
    }
  }
  if (scores.length === 0) return null;
  const sum = scores.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / scores.length) * 10) / 10;
}

function countDueQuickReviews(
  stateMap: Record<string, WardCardStateRecord>,
  nowMs: number,
): number {
  let due = 0;
  for (const state of Object.values(stateMap)) {
    if (!state.dueAtIso) continue;
    const parsed = Date.parse(state.dueAtIso);
    if (Number.isFinite(parsed) && parsed <= nowMs) {
      due += 1;
    }
  }
  return due;
}

function resolveEntityHref(entityType: StudyEntityType, entityId: string): string {
  switch (entityType) {
    case 'pyq':
      return `/pyq/drill/?id=${encodeURIComponent(entityId)}`;
    case 'osce':
      return '/osce/';
    case 'statute':
      return '/medico-legal/?tab=crosswalk';
    case 'mhca':
      return '/medico-legal/?tab=mhca';
    case 'cpg':
      return '/medico-legal/?tab=cpg';
    case 'ward':
      return '/ward-cards/';
  }
}

const HIGHLIGHT_PRIORITY_RANK: Record<StudyAnnotationRecord['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
  none: 3,
  mastered: 4,
};

interface DashboardData {
  activeTimers: PersistedTimerAnchor[];
  pyqAttempts: PyqAttemptRecord[];
  osceSessions: OsceSessionRecord[];
  wardStateMap: Record<string, WardCardStateRecord>;
  annotations: StudyAnnotationRecord[];
  titleMap: Record<string, string>;
  counts: {
    pyqs: number;
    osce: number;
    legal: number;
    ward: number;
    videosTotal: number;
    videosWatched: number;
    videosQuizDone: number;
  };
}

const EMPTY_DASHBOARD_DATA: DashboardData = {
  activeTimers: [],
  pyqAttempts: [],
  osceSessions: [],
  wardStateMap: {},
  annotations: [],
  titleMap: {},
  counts: {
    pyqs: 0,
    osce: 0,
    legal: 0,
    ward: 0,
    videosTotal: 0,
    videosWatched: 0,
    videosQuizDone: 0,
  },
};

export function DashboardClient() {
  const { kbVersion } = useKbReady();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [data, setData] = useState<DashboardData>(EMPTY_DASHBOARD_DATA);
  const [reloadToken, setReloadToken] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const {
    activeTimers,
    pyqAttempts,
    osceSessions,
    wardStateMap,
    annotations,
    titleMap,
    counts,
  } = data;

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const loadedProfile = await profileRepo.getProfile();
        if (!active) return;

        if (!loadedProfile) {
          setProfile(null);
          setData(EMPTY_DASHBOARD_DATA);
          setLoading(false);
          return;
        }

        const [
          timers,
          attempts,
          sessions,
          wardStates,
          allAnnotations,
          pyqs,
          stations,
          wardCards,
          statutes,
          mhcaFlows,
          ipsCpgs,
          videos,
          videoProgressMap,
        ] = await Promise.all([
          timerRepo.listActiveTimers(),
          pyqRepo.listAllAttempts(),
          osceRepo.listSessions(),
          wardRepo.getCardStateMap(),
          annotationsRepo.listAllAnnotations(),
          pyqRepo.listPyqs(),
          osceRepo.listStations(),
          wardRepo.listCards(),
          legalRepo.listStatutes(),
          legalRepo.listMhcaFlows(),
          legalRepo.listIpsCpgs(),
          videoRepo.listVideos(),
          videoRepo.getProgressMap(),
        ]);

        if (!active) return;

        let videosWatched = 0;
        let videosQuizDone = 0;
        for (const video of videos) {
          const vp = videoProgressMap[video.id];
          if (vp?.watchedFlag === 1) videosWatched += 1;
          if ((vp?.quizAttemptsCount ?? 0) > 0) videosQuizDone += 1;
        }

        const nextTitleMap: Record<string, string> = {};
        for (const q of pyqs) nextTitleMap[`pyq:${q.id}`] = q.title;
        for (const s of stations) nextTitleMap[`osce:${s.id}`] = s.title;
        for (const c of wardCards) nextTitleMap[`ward:${c.id}`] = c.title;
        for (const st of statutes) nextTitleMap[`statute:${st.id}`] = st.title;
        for (const f of mhcaFlows) nextTitleMap[`mhca:${f.id}`] = f.title;
        for (const g of ipsCpgs) nextTitleMap[`cpg:${g.id}`] = g.title;

        setProfile(loadedProfile);
        setData({
          activeTimers: timers,
          pyqAttempts: attempts,
          osceSessions: sessions,
          wardStateMap: wardStates,
          annotations: allAnnotations,
          titleMap: nextTitleMap,
          counts: {
            pyqs: pyqs.length,
            osce: stations.length,
            legal: statutes.length + mhcaFlows.length + ipsCpgs.length,
            ward: wardCards.length,
            videosTotal: videos.length,
            videosWatched,
            videosQuizDone,
          },
        });
        setNowMs(Date.now());
        setLoading(false);
      } catch {
        // Leave calm fallback state visible if local storage cannot be read.
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [kbVersion, reloadToken]);

  // Refresh displayed wall-clock snapshot from Date.now() — never decrements counters.
  const hasRunningTimer = useMemo(
    () =>
      activeTimers.some(
        (anchor) => computeTimerSnapshot(anchor, nowMs).status === 'running',
      ),
    [activeTimers, nowMs],
  );

  useEffect(() => {
    if (activeTimers.length === 0) return;

    const refreshClock = () => setNowMs(Date.now());
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshClock();
    };

    window.addEventListener('focus', refreshClock);
    document.addEventListener('visibilitychange', handleVisibility);

    let intervalId: number | undefined;
    if (hasRunningTimer) {
      intervalId = window.setInterval(refreshClock, 1000);
    }

    return () => {
      window.removeEventListener('focus', refreshClock);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [activeTimers.length, hasRunningTimer]);

  const primaryActiveTimer = useMemo(() => {
    if (activeTimers.length === 0) return null;
    const ranked = activeTimers
      .map((anchor) => ({
        anchor,
        snapshot: computeTimerSnapshot(anchor, nowMs),
      }))
      .sort((a, b) => {
        const order = { running: 0, paused: 1, expired: 2, idle: 3 };
        return order[a.snapshot.status] - order[b.snapshot.status];
      });
    return ranked[0];
  }, [activeTimers, nowMs]);

  const highlightItems = useMemo<HighlightItemView[]>(() => {
    return annotations
      .filter(
        (record) =>
          record.priority === 'high' ||
          record.priority === 'medium' ||
          record.highlights.length > 0 ||
          record.personalTips.length > 0,
      )
      .sort(
        (a, b) =>
          HIGHLIGHT_PRIORITY_RANK[a.priority] -
            HIGHLIGHT_PRIORITY_RANK[b.priority] ||
          b.highlights.length - a.highlights.length,
      )
      .slice(0, 6)
      .map((record) => ({
        key: record.id,
        entityType: record.entityType,
        title: titleMap[record.id] ?? record.entityId,
        href: resolveEntityHref(record.entityType, record.entityId),
        priority: record.priority,
        highlightCount: record.highlights.length,
        tipCount: record.personalTips.length,
      }));
  }, [annotations, titleMap]);

  if (loading) {
    return (
      <div className="atmospheric-mist flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="h-4 w-32 rounded-full bg-[var(--surface-soft)]" />
          <div className="h-7 w-3/4 rounded-xl bg-[var(--surface-soft)]" />
          <p className="text-xs text-[var(--muted)]">
            Opening your study space...
          </p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <OnboardingClient
        onComplete={(saved) => {
          setLoading(true);
          setProfile(saved);
          setReloadToken((n) => n + 1);
        }}
      />
    );
  }

  const milestones = computeTrackMilestones(
    profile.track,
    profile.joiningDateIso,
  );
  const avgEssay = computeAverageEssayScore(pyqAttempts);
  const avgOsce = computeAverageOsceScore(osceSessions);
  const dueQuickReviews = countDueQuickReviews(wardStateMap, nowMs);
  const isPracticalOnly = profile.track === 'practical_repeater';

  const basePillars: Record<StudyPillarCard['key'], StudyPillarCard> = {
    pyq: {
      key: 'pyq',
      title: 'PYQ 10-Mark Essays',
      description:
        '18-minute timed answers with Examiner Checklist and Section Marks.',
      href: '/pyq/',
      meta: counts.pyqs > 0 ? `${counts.pyqs} essays` : 'Papers I–IV',
      icon: BookOpen,
    },
    osce: {
      key: 'osce',
      title: '4-Min OSCE Practice',
      description:
        'Timed station sprints and circuits built on 5-point marking sheets.',
      href: '/osce/',
      meta: counts.osce > 0 ? `${counts.osce} stations` : '4-min timer',
      icon: Clock,
    },
    legal: {
      key: 'legal',
      title: 'Indian Laws & IDEAS',
      description:
        'New Law (2023) vs Old Law crosswalks, MHCA pathways, and disability scoring.',
      href: '/medico-legal/',
      meta: counts.legal > 0 ? `${counts.legal} guides` : 'BNS · MHCA · IDEAS',
      icon: Scale,
    },
    ward: {
      key: 'ward',
      title: 'Ward Quick-Cards',
      description:
        'Monitoring ranges, scales, and Quick Review cards for short OPD breaks.',
      href: '/ward-cards/',
      meta:
        dueQuickReviews > 0
          ? `${dueQuickReviews} due today`
          : counts.ward > 0
            ? `${counts.ward} cards`
            : 'Quick Review',
      icon: Layers,
    },
  };

  const orderedPillars = isPracticalOnly
    ? [basePillars.osce, basePillars.ward, basePillars.legal, basePillars.pyq]
    : [basePillars.pyq, basePillars.osce, basePillars.legal, basePillars.ward];

  const trackSubtitle = profile.targetSession
    ? `${TRACK_LABELS[profile.track]} · Target ${profile.targetSession}`
    : `${TRACK_LABELS[profile.track]} · Saved on this device`;

  return (
    <AppShell
      activeNav="home"
      title="Study Dashboard"
      subtitle={trackSubtitle}
    >
      {/* Active wall-clock timer resume banner */}
      {primaryActiveTimer && (
        <section
          aria-label="Active session"
          className="flex flex-col gap-3 rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--amber)]">
              <Play className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold text-[var(--text)]">
                Resume Active Session
              </p>
              <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
                <span>
                  {primaryActiveTimer.anchor.kind === 'essay_18m'
                    ? '18-Min Timed Essay'
                    : '4-Min OSCE Station'}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="font-semibold text-[var(--amber)] tabular-nums">
                  {primaryActiveTimer.snapshot.isExpired
                    ? 'Time finished — open checklist'
                    : `${formatMmSs(primaryActiveTimer.snapshot.remainingTotalMs)} remaining`}
                </span>
                {primaryActiveTimer.snapshot.status === 'paused' && (
                  <span> · Paused</span>
                )}
              </p>
            </div>
          </div>

          <Link
            href={
              primaryActiveTimer.anchor.kind === 'essay_18m'
                ? `/pyq/drill/?id=${encodeURIComponent(primaryActiveTimer.anchor.sessionId)}`
                : `/osce/session/?runId=${encodeURIComponent(primaryActiveTimer.anchor.sessionId)}`
            }
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
          >
            <span>Resume</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Track Milestone & Readiness Card */}
      <section
        aria-label="Track milestone and readiness"
        className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{TRACK_LABELS[profile.track]}</span>
            </span>
            <h2 className="text-lg font-semibold text-[var(--text)]">
              {isPracticalOnly
                ? 'Practical Target & Readiness'
                : 'Residency Milestones & Readiness'}
            </h2>
          </div>

          <Link
            href="/settings/"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
          >
            Edit track
          </Link>
        </div>

        {isPracticalOnly ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)]/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
              Clearance Benchmark
            </p>
            <p className="text-2xl font-semibold text-[var(--text)] tabular-nums">
              {'>=150 / 300 (no grace marks)'}
            </p>
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              OSCE 100 marks · Long & Short Cases 100 · Ward Rounds 40 · Viva 60.
              Start with 4-minute stations to build calm recall speed.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-3">
            {milestones.map((milestone) => {
              const statusMeta = MILESTONE_STATUS_META[milestone.status];
              const daysHint = formatDaysHint(milestone.daysRemaining);
              return (
                <li
                  key={milestone.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <span
                      className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                    >
                      {daysHint ?? statusMeta.label}
                    </span>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {milestone.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--muted)]">
                      {milestone.subtitle}
                    </p>
                  </div>
                  {milestone.dueDateIso && (
                    <p className="text-xs font-medium text-[var(--text)] tabular-nums">
                      Target: {milestone.dueDateIso}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Readiness stats row */}
        <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-[var(--muted)]">Essay Avg</span>
            <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
              {avgEssay !== null ? `${avgEssay} / 10` : '—'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-[var(--muted)]">OSCE Avg</span>
            <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
              {avgOsce !== null ? `${avgOsce} / 5` : '—'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-[var(--muted)]">Quick Review</span>
            <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
              {dueQuickReviews} due
            </span>
          </div>
        </div>
      </section>

      {/* Study Pillars */}
      <section aria-label="Study modules" className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-[var(--text)]">
          Study Pillars
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {orderedPillars.map((pillar, index) => {
            const Icon = pillar.icon;
            const isRecommendedFirst = isPracticalOnly && index === 0;
            return (
              <Link
                key={pillar.key}
                href={pillar.href}
                className={`group flex min-h-[140px] flex-col justify-between gap-3 rounded-2xl border p-5 transition-all hover:border-[var(--primary)]/50 ${
                  isRecommendedFirst
                    ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                      isRecommendedFirst
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'bg-[var(--surface-soft)] text-[var(--muted)]'
                    }`}
                  >
                    {isRecommendedFirst ? 'Start here' : pillar.meta}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="flex items-center justify-between gap-2 text-base font-semibold text-[var(--text)]">
                    <span>{pillar.title}</span>
                    <ArrowRight
                      className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--primary)]"
                      aria-hidden="true"
                    />
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    {pillar.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Suggested Videos & Quizzes Card */}
      <section aria-label="Suggested videos and quizzes">
        <Link
          href="/videos/"
          className="group flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm transition-colors hover:border-[var(--primary)]/50 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Video className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-[var(--text)]">
                Suggested Videos &amp; Quizzes
              </h2>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Watch focused psychiatry lectures and unlock 3-question checks
                saved on this device.
              </p>
              <p className="text-xs font-semibold text-[var(--primary)] tabular-nums">
                {counts.videosWatched} / {counts.videosTotal} watched ·{' '}
                {counts.videosQuizDone} quizzes done
              </p>
            </div>
          </div>

          <span className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-4 text-sm font-semibold text-[var(--primary)] transition-transform group-hover:translate-x-0.5">
            <span>Browse Videos</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* High-Priority & Highlights Strip */}
      {highlightItems.length > 0 && (
        <section
          aria-label="High-priority and highlighted study items"
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-2">
            <Star
              className="h-4 w-4 text-[var(--amber)]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[var(--text)]">
              High-Priority &amp; Highlights
            </h2>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {highlightItems.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 transition-colors hover:border-[var(--primary)]/40"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                    {item.priority === 'high' && (
                      <span className="font-semibold text-[var(--crimson)]">
                        High priority
                      </span>
                    )}
                    {item.priority === 'medium' && (
                      <span className="font-semibold text-[var(--amber)]">
                        Medium priority
                      </span>
                    )}
                    {item.highlightCount > 0 && (
                      <span className="tabular-nums">
                        {item.highlightCount}{' '}
                        {item.highlightCount === 1 ? 'highlight' : 'highlights'}
                      </span>
                    )}
                    {item.tipCount > 0 && (
                      <span className="tabular-nums">
                        {item.tipCount} {item.tipCount === 1 ? 'tip' : 'tips'}
                      </span>
                    )}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[var(--muted)]"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
