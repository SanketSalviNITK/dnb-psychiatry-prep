export type LeitnerBox = 1 | 2 | 3 | 4;

export type LeitnerOutcome = 'again' | 'good';

const BOX_INTERVAL_DAYS: Record<LeitnerBox, number> = {
  1: 1,
  2: 3,
  3: 7,
  4: 21,
};

const MS_PER_DAY = 86_400_000;

/**
 * Advances or resets a 4-box Leitner spaced-repetition card (1d -> 3d -> 7d -> 21d).
 */
export function advanceLeitnerCard(
  currentBox: LeitnerBox,
  outcome: LeitnerOutcome,
  nowIso: string,
): { nextBox: LeitnerBox; intervalDays: number; dueAtIso: string } {
  const nextBox: LeitnerBox =
    outcome === 'again'
      ? 1
      : (Math.min(4, currentBox + 1) as LeitnerBox);
  const intervalDays = BOX_INTERVAL_DAYS[nextBox];

  const parsedNowMs = Date.parse(nowIso);
  const baseMs = Number.isFinite(parsedNowMs) ? parsedNowMs : Date.now();
  const dueAtIso = new Date(baseMs + intervalDays * MS_PER_DAY).toISOString();

  return {
    nextBox,
    intervalDays,
    dueAtIso,
  };
}
