export type ResidencyTrack =
  | '3yr_primary'
  | '2yr_pdcet'
  | 'practical_repeater';

export interface TrackMilestone {
  id: string;
  title: string;
  subtitle: string;
  dueDateIso: string | null;
  daysRemaining: number | null;
  status: 'upcoming' | 'due_soon' | 'overdue' | 'info';
}

const MS_PER_DAY = 86_400_000;
const DUE_SOON_WINDOW_DAYS = 30;

function parseIsoDateUtc(iso: string | null | undefined): Date | null {
  if (!iso || typeof iso !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

function formatUtcDateIso(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function addMonthsUtc(date: Date, months: number): Date {
  const targetYear = date.getUTCFullYear();
  const targetMonthIndex = date.getUTCMonth() + months;
  const firstOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex, 1));
  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      firstOfTargetMonth.getUTCFullYear(),
      firstOfTargetMonth.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();
  const clampedDay = Math.min(date.getUTCDate(), lastDayOfTargetMonth);
  return new Date(
    Date.UTC(
      firstOfTargetMonth.getUTCFullYear(),
      firstOfTargetMonth.getUTCMonth(),
      clampedDay,
    ),
  );
}

function buildDatedMilestone(
  id: string,
  title: string,
  subtitle: string,
  dueDate: Date | null,
  referenceDate: Date,
): TrackMilestone {
  if (!dueDate) {
    return {
      id,
      title,
      subtitle,
      dueDateIso: null,
      daysRemaining: null,
      status: 'info',
    };
  }

  const daysRemaining = Math.round(
    (dueDate.getTime() - referenceDate.getTime()) / MS_PER_DAY,
  );
  let status: TrackMilestone['status'] = 'upcoming';
  if (daysRemaining < 0) {
    status = 'overdue';
  } else if (daysRemaining <= DUE_SOON_WINDOW_DAYS) {
    status = 'due_soon';
  }

  return {
    id,
    title,
    subtitle,
    dueDateIso: formatUtcDateIso(dueDate),
    daysRemaining,
    status,
  };
}

/**
 * Computes NBEMS residency milestones tailored to the candidate's track.
 * Degrades gracefully when `joiningDateIso` is null or invalid without returning `NaN`.
 */
export function computeTrackMilestones(
  track: ResidencyTrack,
  joiningDateIso: string | null,
  referenceDateIso?: string,
): TrackMilestone[] {
  if (track === 'practical_repeater') {
    return [
      {
        id: 'practical_target',
        title: 'NBEMS Practical Clearance Target',
        subtitle:
          'Practical-only focus: >=150/300 aggregate (zero grace marks; OSCE 100m, Cases 100m, Ward Rounds 40m, Viva 60m)',
        dueDateIso: null,
        daysRemaining: null,
        status: 'info',
      },
    ];
  }

  const now = new Date();
  const fallbackRef = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const referenceDate = parseIsoDateUtc(referenceDateIso) ?? fallbackRef;
  const joiningDate = parseIsoDateUtc(joiningDateIso);

  if (track === '3yr_primary') {
    return [
      buildDatedMilestone(
        'thesis_protocol',
        'Thesis Protocol Submission',
        'IEC-approved thesis protocol due online (+180 days from joining)',
        joiningDate ? addDaysUtc(joiningDate, 180) : null,
        referenceDate,
      ),
      {
        id: 'external_fat_yr2',
        title: 'External Formative Assessment (FAT Year 2)',
        subtitle:
          'Mandatory Year-2 NBEMS FAT (Theory + WPBCA + Counselling) required for Final eligibility',
        dueDateIso: null,
        daysRemaining: null,
        status: 'info',
      },
      buildDatedMilestone(
        'full_thesis',
        'Full Thesis Submission',
        'Standard window at +26 months (+27 months late window with fee)',
        joiningDate ? addMonthsUtc(joiningDate, 26) : null,
        referenceDate,
      ),
    ];
  }

  return [
    buildDatedMilestone(
      'thesis_protocol',
      'Thesis Protocol Submission',
      'IEC-approved thesis protocol due online (+90 days from joining)',
      joiningDate ? addDaysUtc(joiningDate, 90) : null,
      referenceDate,
    ),
    {
      id: 'external_fat_yr1',
      title: 'External Formative Assessment (FAT Year 1)',
      subtitle:
        'Mandatory Year-1 NBEMS FAT (Theory + WPBCA + Counselling) required for Final eligibility',
      dueDateIso: null,
      daysRemaining: null,
      status: 'info',
    },
    buildDatedMilestone(
      'full_thesis',
      'Full Thesis Submission',
      'Standard window at +15 months (+16 months late window with fee)',
      joiningDate ? addMonthsUtc(joiningDate, 15) : null,
      referenceDate,
    ),
  ];
}

/**
 * Evaluates NBEMS 4-paper theory aggregate against the 200/400 (50%) threshold.
 */
export function evaluateTheoryAggregate(
  paperScores: [number, number, number, number],
): { total: number; max: 400; percent: number; passedAggregate: boolean } {
  const max = 400 as const;
  const total = paperScores.reduce(
    (sum, s) => sum + (Number.isFinite(s) ? Math.max(0, s) : 0),
    0,
  );
  const percent = Math.round((total / max) * 10000) / 100;
  return {
    total,
    max,
    percent,
    passedAggregate: total >= 200,
  };
}

/**
 * Evaluates NBEMS practical score against the 50% (150/300, zero grace) requirement.
 */
export function evaluatePracticalScore(
  score: number,
  max = 300,
): { score: number; max: number; percent: number; passed: boolean } {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 300;
  const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
  const percent = Math.round((safeScore / safeMax) * 10000) / 100;
  return {
    score: safeScore,
    max: safeMax,
    percent,
    passed: safeScore * 2 >= safeMax,
  };
}
