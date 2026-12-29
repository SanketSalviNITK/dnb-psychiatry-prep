import { describe, expect, it } from 'vitest';
import { computeIdeasScore, type IdeasInput } from './calculator';

describe('IDEAS disability calculator (calculator.ts)', () => {
  it('returns globalScore 0 and no_disability when TDS is 0 regardless of DOI', () => {
    const result = computeIdeasScore({
      selfCare: 0,
      interpersonalActivities: 0,
      communicationUnderstanding: 0,
      work: 0,
      durationBand: 'gt_10y',
    });

    expect(result).toEqual({
      domainSum: 0,
      doiWeight: 4,
      globalScore: 0,
      severity: 'no_disability',
      percentBandLabel: '0%',
      meetsRpwdBenchmark: false,
    });
  });

  it('classifies boundary scores accurately across mild, moderate, severe, and profound bands', () => {
    // GDS = 6 -> Mild (<40%), false
    expect(
      computeIdeasScore({
        selfCare: 1,
        interpersonalActivities: 1,
        communicationUnderstanding: 1,
        work: 1,
        durationBand: '2_to_5y', // +2
      }),
    ).toEqual({
      domainSum: 4,
      doiWeight: 2,
      globalScore: 6,
      severity: 'mild',
      percentBandLabel: '<40%',
      meetsRpwdBenchmark: false,
    });

    // GDS = 7 -> Moderate (40%–70%), true
    expect(
      computeIdeasScore({
        selfCare: 2,
        interpersonalActivities: 1,
        communicationUnderstanding: 1,
        work: 1,
        durationBand: '2_to_5y', // +2
      }),
    ).toEqual({
      domainSum: 5,
      doiWeight: 2,
      globalScore: 7,
      severity: 'moderate',
      percentBandLabel: '40%–70%',
      meetsRpwdBenchmark: true,
    });

    // GDS = 13 -> Moderate (40%–70%), true
    expect(
      computeIdeasScore({
        selfCare: 3,
        interpersonalActivities: 3,
        communicationUnderstanding: 2,
        work: 2,
        durationBand: '6_to_10y', // +3
      }),
    ).toEqual({
      domainSum: 10,
      doiWeight: 3,
      globalScore: 13,
      severity: 'moderate',
      percentBandLabel: '40%–70%',
      meetsRpwdBenchmark: true,
    });

    // GDS = 14 -> Severe (71%–99%), true
    expect(
      computeIdeasScore({
        selfCare: 3,
        interpersonalActivities: 3,
        communicationUnderstanding: 3,
        work: 2,
        durationBand: '6_to_10y', // +3
      }),
    ).toEqual({
      domainSum: 11,
      doiWeight: 3,
      globalScore: 14,
      severity: 'severe',
      percentBandLabel: '71%–99%',
      meetsRpwdBenchmark: true,
    });

    // GDS = 19 -> Severe (71%–99%), true
    expect(
      computeIdeasScore({
        selfCare: 4,
        interpersonalActivities: 4,
        communicationUnderstanding: 4,
        work: 3,
        durationBand: 'gt_10y', // +4
      }),
    ).toEqual({
      domainSum: 15,
      doiWeight: 4,
      globalScore: 19,
      severity: 'severe',
      percentBandLabel: '71%–99%',
      meetsRpwdBenchmark: true,
    });

    // GDS = 20 -> Profound (100%), true
    expect(
      computeIdeasScore({
        selfCare: 4,
        interpersonalActivities: 4,
        communicationUnderstanding: 4,
        work: 4,
        durationBand: 'gt_10y', // +4
      }),
    ).toEqual({
      domainSum: 16,
      doiWeight: 4,
      globalScore: 20,
      severity: 'profound',
      percentBandLabel: '100%',
      meetsRpwdBenchmark: true,
    });
  });

  it('rejects out-of-range or non-integer domain scores with RangeError', () => {
    const invalidInputs = [
      { selfCare: -1, interpersonalActivities: 0, communicationUnderstanding: 0, work: 0, durationBand: 'lt_2y' },
      { selfCare: 5, interpersonalActivities: 0, communicationUnderstanding: 0, work: 0, durationBand: 'lt_2y' },
      { selfCare: 1.5, interpersonalActivities: 0, communicationUnderstanding: 0, work: 0, durationBand: 'lt_2y' },
    ];

    for (const input of invalidInputs) {
      expect(() => computeIdeasScore(input as unknown as IdeasInput)).toThrow(RangeError);
    }
  });
});
