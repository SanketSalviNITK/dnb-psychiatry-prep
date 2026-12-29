export type IdeasDomainScore = 0 | 1 | 2 | 3 | 4;

export type IdeasDurationBand = 'lt_2y' | '2_to_5y' | '6_to_10y' | 'gt_10y';

export type IdeasSeverityCategory =
  | 'no_disability'
  | 'mild'
  | 'moderate'
  | 'severe'
  | 'profound';

export interface IdeasInput {
  selfCare: IdeasDomainScore;
  interpersonalActivities: IdeasDomainScore;
  communicationUnderstanding: IdeasDomainScore;
  work: IdeasDomainScore;
  durationBand: IdeasDurationBand;
}

export interface IdeasComputedResult {
  domainSum: number;
  doiWeight: 1 | 2 | 3 | 4;
  globalScore: number;
  severity: IdeasSeverityCategory;
  percentBandLabel: string;
  meetsRpwdBenchmark: boolean;
}

const DOI_WEIGHT_MAP: Record<IdeasDurationBand, 1 | 2 | 3 | 4> = {
  lt_2y: 1,
  '2_to_5y': 2,
  '6_to_10y': 3,
  gt_10y: 4,
};

function assertValidDomainScore(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 4) {
    throw new RangeError(
      `IDEAS domain score "${name}" must be an integer between 0 and 4; received ${String(value)}`,
    );
  }
}

/**
 * Deterministic RPWD Act 2016 IDEAS disability score calculator.
 * Enforces TDS === 0 -> globalScore = 0 and GDS >= 7 -> >=40% benchmark eligibility.
 */
export function computeIdeasScore(input: IdeasInput): IdeasComputedResult {
  assertValidDomainScore('selfCare', input.selfCare);
  assertValidDomainScore('interpersonalActivities', input.interpersonalActivities);
  assertValidDomainScore(
    'communicationUnderstanding',
    input.communicationUnderstanding,
  );
  assertValidDomainScore('work', input.work);

  const domainSum =
    input.selfCare +
    input.interpersonalActivities +
    input.communicationUnderstanding +
    input.work;

  const doiWeight = DOI_WEIGHT_MAP[input.durationBand];
  const globalScore = domainSum === 0 ? 0 : domainSum + doiWeight;

  if (globalScore === 0) {
    return {
      domainSum,
      doiWeight,
      globalScore,
      severity: 'no_disability',
      percentBandLabel: '0%',
      meetsRpwdBenchmark: false,
    };
  }

  if (globalScore <= 6) {
    return {
      domainSum,
      doiWeight,
      globalScore,
      severity: 'mild',
      percentBandLabel: '<40%',
      meetsRpwdBenchmark: false,
    };
  }

  if (globalScore <= 13) {
    return {
      domainSum,
      doiWeight,
      globalScore,
      severity: 'moderate',
      percentBandLabel: '40%–70%',
      meetsRpwdBenchmark: true,
    };
  }

  if (globalScore <= 19) {
    return {
      domainSum,
      doiWeight,
      globalScore,
      severity: 'severe',
      percentBandLabel: '71%–99%',
      meetsRpwdBenchmark: true,
    };
  }

  return {
    domainSum,
    doiWeight,
    globalScore,
    severity: 'profound',
    percentBandLabel: '100%',
    meetsRpwdBenchmark: true,
  };
}
