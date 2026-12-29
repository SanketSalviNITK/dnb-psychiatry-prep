'use client';

import type { OsceBucket, OsceStimulus } from '@/domain/kb/schemas';

export const OSCE_BUCKET_ORDER: OsceBucket[] = [
  'psychopathology_vignette',
  'rating_scale_psychometry',
  'investigations_monitoring',
  'acute_pharmacology_ect',
  'mhca_ethics_communication',
];

export const OSCE_BUCKET_LABELS: Record<OsceBucket, string> = {
  psychopathology_vignette: 'Psychopathology',
  rating_scale_psychometry: 'Rating Scales',
  investigations_monitoring: 'Labs & Monitoring',
  acute_pharmacology_ect: 'Pharmacology & ECT',
  mhca_ethics_communication: 'Laws & Communication',
};

type SchematicId = Extract<OsceStimulus, { kind: 'schematic' }>['schematicId'];

function ClozapineAncSvg() {
  return (
    <svg
      viewBox="0 0 640 210"
      role="img"
      aria-label="Clozapine ANC monitoring gates, 48-hour reset rule, and early myocarditis check"
      className="h-auto w-full"
    >
      <title>Clozapine Monitoring Safety Gates</title>
      <rect
        x="4"
        y="4"
        width="632"
        height="202"
        rx="16"
        fill="var(--surface-soft)"
        stroke="var(--border)"
      />
      <text
        x="24"
        y="30"
        fontSize="13"
        fontWeight="700"
        fill="var(--text)"
      >
        Clozapine Safety Gates (Exam Schematic)
      </text>

      {/* ANC Zone Bar */}
      <text x="24" y="54" fontSize="11" fontWeight="600" fill="var(--muted)">
        1. Weekly ANC Thresholds (per uL)
      </text>
      <rect
        x="24"
        y="62"
        width="196"
        height="46"
        rx="10"
        fill="var(--primary-soft)"
        stroke="var(--primary)"
        strokeOpacity="0.4"
      />
      <text x="38" y="82" fontSize="12" fontWeight="700" fill="var(--primary)">
        &gt;= 1,500
      </text>
      <text x="38" y="99" fontSize="10.5" fill="var(--text)">
        Routine continue schedule
      </text>

      <rect
        x="228"
        y="62"
        width="192"
        height="46"
        rx="10"
        fill="var(--amber-soft)"
        stroke="var(--amber)"
        strokeOpacity="0.45"
      />
      <text x="242" y="82" fontSize="12" fontWeight="700" fill="var(--amber)">
        1,000 – 1,499
      </text>
      <text x="242" y="99" fontSize="10.5" fill="var(--text)">
        Alert: check fever, repeat CBC
      </text>

      <rect
        x="428"
        y="62"
        width="188"
        height="46"
        rx="10"
        fill="var(--crimson-soft)"
        stroke="var(--crimson)"
        strokeOpacity="0.5"
      />
      <text x="442" y="82" fontSize="12" fontWeight="700" fill="var(--crimson)">
        &lt; 1,000 (Critical)
      </text>
      <text x="442" y="99" fontSize="10.5" fill="var(--text)">
        Hold immediately · Haematology
      </text>

      {/* Bottom Gate Cards */}
      <rect
        x="24"
        y="126"
        width="288"
        height="62"
        rx="12"
        fill="var(--surface)"
        stroke="var(--border)"
      />
      <text x="40" y="149" fontSize="11.5" fontWeight="700" fill="var(--accent)">
        2. Missed-Dose Reset Rule
      </text>
      <text x="40" y="167" fontSize="11" fill="var(--text)">
        Gap &gt; 48 hours -&gt; restart at 12.5 mg
      </text>
      <text x="40" y="181" fontSize="10" fill="var(--muted)">
        Never resume full maintenance dose directly
      </text>

      <rect
        x="328"
        y="126"
        width="288"
        height="62"
        rx="12"
        fill="var(--surface)"
        stroke="var(--border)"
      />
      <text x="344" y="149" fontSize="11.5" fontWeight="700" fill="var(--amber)">
        3. Myocarditis Window (Weeks 1–8)
      </text>
      <text x="344" y="167" fontSize="11" fill="var(--text)">
        Fever + tachycardia -&gt; CRP, Troponin, ECG
      </text>
      <text x="344" y="181" fontSize="10" fill="var(--muted)">
        Peak surveillance in weeks 2–4
      </text>
    </svg>
  );
}

function EctSetupSvg() {
  const steps = [
    { num: '1', title: 'Consent & Law', detail: 'MHCA Sec 95 · Modified only', tone: 'primary' },
    { num: '2', title: 'Pre-Check', detail: 'NPO 6–8h · Hold benzos', tone: 'accent' },
    { num: '3', title: 'Cuff & Airway', detail: 'Cuff before relaxant · Bite-block', tone: 'primary' },
    { num: '4', title: 'Monitoring', detail: 'EEG · ECG · SpO2 · EtCO2', tone: 'accent' },
    { num: '5', title: 'Rescue Kit', detail: 'O2 · Suction · IV lorazepam', tone: 'amber' },
  ] as const;

  const palette = {
    primary: { bg: 'var(--primary-soft)', fg: 'var(--primary)' },
    accent: { bg: 'var(--accent-soft)', fg: 'var(--accent)' },
    amber: { bg: 'var(--amber-soft)', fg: 'var(--amber)' },
  };

  return (
    <svg
      viewBox="0 0 640 164"
      role="img"
      aria-label="Modified ECT suite readiness checklist flow"
      className="h-auto w-full"
    >
      <title>Modified ECT Setup Checklist</title>
      <rect
        x="4"
        y="4"
        width="632"
        height="156"
        rx="16"
        fill="var(--surface-soft)"
        stroke="var(--border)"
      />
      <text x="24" y="30" fontSize="13" fontWeight="700" fill="var(--text)">
        Modified ECT Suite Safety Sequence
      </text>

      {steps.map((step, idx) => {
        const x = 20 + idx * 121;
        const colors = palette[step.tone];
        return (
          <g key={step.num}>
            <rect
              x={x}
              y="48"
              width="112"
              height="92"
              rx="12"
              fill="var(--surface)"
              stroke="var(--border)"
            />
            <circle cx={x + 22} cy="70" r="11" fill={colors.bg} />
            <text
              x={x + 22}
              y="74"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={colors.fg}
            >
              {step.num}
            </text>
            <text
              x={x + 12}
              y="98"
              fontSize="11"
              fontWeight="700"
              fill="var(--text)"
            >
              {step.title}
            </text>
            <text x={x + 12} y="116" fontSize="9.2" fill="var(--muted)">
              {step.detail.split(' · ')[0]}
            </text>
            <text x={x + 12} y="129" fontSize="9.2" fill="var(--muted)">
              {step.detail.split(' · ')[1] ?? ''}
            </text>
            {idx < steps.length - 1 && (
              <path
                d={`M${x + 114} 94 L${x + 120} 94`}
                stroke="var(--muted)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function LithiumRangeSvg() {
  return (
    <svg
      viewBox="0 0 640 168"
      role="img"
      aria-label="Serum lithium 12-hour trough concentration zones from 0.4 to 1.5+ mEq/L"
      className="h-auto w-full"
    >
      <title>Serum Lithium 12-Hour Trough Bands</title>
      <rect
        x="4"
        y="4"
        width="632"
        height="160"
        rx="16"
        fill="var(--surface-soft)"
        stroke="var(--border)"
      />
      <text x="24" y="30" fontSize="13" fontWeight="700" fill="var(--text)">
        12-Hour Post-Dose Serum Lithium Bands (mEq/L)
      </text>

      {/* Segments */}
      <rect
        x="24"
        y="50"
        width="104"
        height="48"
        rx="8"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeOpacity="0.35"
      />
      <text x="76" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
        0.4 – 0.6
      </text>
      <text x="76" y="88" textAnchor="middle" fontSize="9.8" fill="var(--text)">
        Elderly
      </text>

      <rect
        x="134"
        y="50"
        width="124"
        height="48"
        rx="8"
        fill="var(--primary-soft)"
        stroke="var(--primary)"
        strokeOpacity="0.45"
      />
      <text x="196" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--primary)">
        0.6 – 0.8
      </text>
      <text x="196" y="88" textAnchor="middle" fontSize="9.8" fill="var(--text)">
        Maintenance
      </text>

      <rect
        x="264"
        y="50"
        width="124"
        height="48"
        rx="8"
        fill="var(--primary-soft)"
        stroke="var(--primary)"
        strokeOpacity="0.35"
      />
      <text x="326" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--primary)">
        0.8 – 1.2
      </text>
      <text x="326" y="88" textAnchor="middle" fontSize="9.8" fill="var(--text)">
        Acute Mania
      </text>

      <rect
        x="394"
        y="50"
        width="104"
        height="48"
        rx="8"
        fill="var(--amber-soft)"
        stroke="var(--amber)"
        strokeOpacity="0.45"
      />
      <text x="446" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--amber)">
        1.2 – 1.5
      </text>
      <text x="446" y="88" textAnchor="middle" fontSize="9.8" fill="var(--text)">
        Caution
      </text>

      <rect
        x="504"
        y="50"
        width="112"
        height="48"
        rx="8"
        fill="var(--crimson-soft)"
        stroke="var(--crimson)"
        strokeOpacity="0.5"
      />
      <text x="560" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--crimson)">
        &gt;= 1.5
      </text>
      <text x="560" y="88" textAnchor="middle" fontSize="9.8" fill="var(--text)">
        Toxic Zone
      </text>

      <text x="24" y="124" fontSize="10.5" fontWeight="600" fill="var(--muted)">
        Routine Monitoring (every 3–6 mo): Serum Li · eGFR/Creatinine · TSH · Calcium
      </text>
      <text x="24" y="142" fontSize="10" fill="var(--muted)">
        Avoid NSAIDs, thiazides, ACEi/ARBs, and dehydration; check trough 12h after evening dose.
      </text>
    </svg>
  );
}

function MhcaAdmissionSvg() {
  return (
    <svg
      viewBox="0 0 640 198"
      role="img"
      aria-label="MHCA 2017 admission pathway based on capacity under Section 4"
      className="h-auto w-full"
    >
      <title>MHCA 2017 Admission Pathway</title>
      <rect
        x="4"
        y="4"
        width="632"
        height="190"
        rx="16"
        fill="var(--surface-soft)"
        stroke="var(--border)"
      />
      <text x="24" y="30" fontSize="13" fontWeight="700" fill="var(--text)">
        MHCA 2017 Capacity-Based Admission Flow
      </text>

      {/* Top node */}
      <rect
        x="210"
        y="44"
        width="220"
        height="44"
        rx="12"
        fill="var(--surface)"
        stroke="var(--accent)"
        strokeOpacity="0.5"
      />
      <text x="320" y="63" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--accent)">
        Capacity Check (Sec 4)
      </text>
      <text x="320" y="79" textAnchor="middle" fontSize="9.5" fill="var(--muted)">
        Understand · Appreciate · Communicate
      </text>

      {/* Branch lines */}
      <path
        d="M270 88 L155 112 M370 88 L465 112"
        stroke="var(--muted)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Independent branch */}
      <rect
        x="28"
        y="112"
        width="244"
        height="64"
        rx="12"
        fill="var(--primary-soft)"
        stroke="var(--primary)"
        strokeOpacity="0.4"
      />
      <text x="44" y="135" fontSize="11.5" fontWeight="700" fill="var(--primary)">
        Has Capacity: Independent (Sec 86)
      </text>
      <text x="44" y="152" fontSize="10" fill="var(--text)">
        Voluntary request · May discharge self
      </text>
      <text x="44" y="166" fontSize="9.5" fill="var(--muted)">
        Respect Advance Directive (Sec 5)
      </text>

      {/* Supported branch */}
      <rect
        x="292"
        y="112"
        width="320"
        height="64"
        rx="12"
        fill="var(--amber-soft)"
        stroke="var(--amber)"
        strokeOpacity="0.45"
      />
      <text x="308" y="135" fontSize="11.5" fontWeight="700" fill="var(--amber)">
        Lacks Capacity + Risk: Supported (Sec 89)
      </text>
      <text x="308" y="152" fontSize="10" fill="var(--text)">
        NR applies · 2 independent opinions · Cap &lt;= 30d
      </text>
      <text x="308" y="166" fontSize="9.5" fill="var(--muted)">
        Notify MHRB: 7d (3d women/minors) · Sec 90 &gt; 30d
      </text>
    </svg>
  );
}

function NeuroPathwaySvg() {
  return (
    <svg
      viewBox="0 0 640 176"
      role="img"
      aria-label="Schematic comparison between delirium arousal-attention network and depression affective-limbic slowing"
      className="h-auto w-full"
    >
      <title>Attention Network vs Affective Circuit Schematic</title>
      <rect
        x="4"
        y="4"
        width="632"
        height="168"
        rx="16"
        fill="var(--surface-soft)"
        stroke="var(--border)"
      />
      <text x="24" y="30" fontSize="13" fontWeight="700" fill="var(--text)">
        Delirium vs Late-Life Depression: Circuit Cue
      </text>

      {/* Delirium Card */}
      <rect
        x="24"
        y="46"
        width="288"
        height="108"
        rx="12"
        fill="var(--surface)"
        stroke="var(--amber)"
        strokeOpacity="0.45"
      />
      <text x="40" y="68" fontSize="12" fontWeight="700" fill="var(--amber)">
        Hypoactive Delirium
      </text>
      <rect x="40" y="80" width="110" height="28" rx="8" fill="var(--amber-soft)" />
      <text x="95" y="98" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--amber)">
        Reticular Arousal
      </text>
      <path d="M153 94 L169 94" stroke="var(--amber)" strokeWidth="1.8" />
      <rect x="172" y="80" width="124" height="28" rx="8" fill="var(--amber-soft)" />
      <text x="234" y="98" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--amber)">
        Cortical Attention
      </text>
      <text x="40" y="127" fontSize="10.2" fill="var(--text)">
        Acute onset · Waxing-waning · Sundowning
      </text>
      <text x="40" y="142" fontSize="9.8" fill="var(--muted)">
        Screen with CAM / 4AT · Find medical cause
      </text>

      {/* Depression Card */}
      <rect
        x="328"
        y="46"
        width="288"
        height="108"
        rx="12"
        fill="var(--surface)"
        stroke="var(--primary)"
        strokeOpacity="0.4"
      />
      <text x="344" y="68" fontSize="12" fontWeight="700" fill="var(--primary)">
        Late-Life Depression
      </text>
      <rect x="344" y="80" width="112" height="28" rx="8" fill="var(--primary-soft)" />
      <text x="400" y="98" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--primary)">
        Limbic Affect
      </text>
      <path d="M459 94 L475 94" stroke="var(--primary)" strokeWidth="1.8" />
      <rect x="478" y="80" width="122" height="28" rx="8" fill="var(--primary-soft)" />
      <text x="539" y="98" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--primary)">
        Frontal Drive
      </text>
      <text x="344" y="127" fontSize="10.2" fill="var(--text)">
        Subacute onset · Orientation usually intact
      </text>
      <text x="344" y="142" fontSize="9.8" fill="var(--muted)">
        Sustained low mood &amp; anhedonia without flux
      </text>
    </svg>
  );
}

const SCHEMATIC_RENDERERS: Record<SchematicId, () => React.ReactNode> = {
  clozapine_anc: ClozapineAncSvg,
  ect_setup: EctSetupSvg,
  lithium_range: LithiumRangeSvg,
  mhca_admission: MhcaAdmissionSvg,
  neuro_pathway: NeuroPathwaySvg,
};

export interface StimulusRendererProps {
  stimulus: OsceStimulus;
}

export function StimulusRenderer({ stimulus }: StimulusRendererProps) {
  if (stimulus.kind === 'none') {
    return null;
  }

  if (stimulus.kind === 'lab_panel') {
    return (
      <section
        aria-label={stimulus.title}
        className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text)]">
            {stimulus.title}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[440px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted)]">
                <th className="px-4 py-2.5">Analyte</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5">Reference Range</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {stimulus.rows.map((row) => {
                const isCritical = row.flag === 'critical';
                const isAbnormal = row.flag === 'high' || row.flag === 'low';
                return (
                  <tr
                    key={row.analyte}
                    className={`border-b border-[var(--border)]/70 last:border-b-0 ${
                      isCritical ? 'bg-[var(--crimson-soft)]/50' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-[var(--text)]">
                      {row.analyte}
                    </td>
                    <td
                      className={`px-4 py-3 font-semibold tabular-nums ${
                        isCritical
                          ? 'text-[var(--crimson)]'
                          : isAbnormal
                            ? 'text-[var(--amber)]'
                            : 'text-[var(--text)]'
                      }`}
                    >
                      {row.value}
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)] tabular-nums">
                      {row.referenceRange}
                    </td>
                    <td className="px-4 py-3">
                      {isCritical ? (
                        <span className="inline-flex rounded-full border border-[var(--crimson)]/35 bg-[var(--crimson-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--crimson)]">
                          Critical
                        </span>
                      ) : row.flag === 'high' ? (
                        <span className="inline-flex rounded-full border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--amber)]">
                          High
                        </span>
                      ) : row.flag === 'low' ? (
                        <span className="inline-flex rounded-full border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--amber)]">
                          Low
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--muted)]">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (stimulus.kind === 'scale_excerpt') {
    return (
      <section
        aria-label={stimulus.scaleName}
        className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text)]">
            {stimulus.scaleName}
          </h2>
        </div>

        <dl className="divide-y divide-[var(--border)]/70">
          {stimulus.items.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <dt className="text-sm font-medium text-[var(--text)]">
                {item.label}
              </dt>
              <dd className="text-sm font-semibold text-[var(--accent)] tabular-nums sm:text-right">
                {item.scoreOrFinding}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  const renderSchematic = SCHEMATIC_RENDERERS[stimulus.schematicId];

  return (
    <figure className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
      <div className="overflow-hidden rounded-xl">{renderSchematic()}</div>
      <figcaption className="flex flex-col gap-0.5 px-1">
        <p className="text-sm leading-relaxed text-[var(--text)]">
          {stimulus.caption}
        </p>
        <p className="text-xs text-[var(--muted)]">{stimulus.attribution}</p>
      </figcaption>
    </figure>
  );
}
