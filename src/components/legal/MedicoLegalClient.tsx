'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/common/AppShell';
import { useKbReady } from '@/components/common/KbBootProvider';
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type {
  IpsCpgBrief,
  MhcaFlowCard,
  StatuteCrosswalkCard,
} from '@/domain/kb/schemas';
import type {
  IdeasAssessmentRecord,
  StudyAnnotationRecord,
  StudyEntityType,
} from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { legalRepo } from '@/storage/repositories/legal.repo';
import { IdeasCalculatorTab } from './IdeasCalculatorTab';
import { IpsCpgTab } from './IpsCpgTab';
import { MhcaFlowsTab } from './MhcaFlowsTab';
import { StatuteCrosswalkTab } from './StatuteCrosswalkTab';

export type MedicoLegalTab = 'crosswalk' | 'mhca' | 'ideas' | 'cpg';

const VALID_TABS: MedicoLegalTab[] = ['crosswalk', 'mhca', 'ideas', 'cpg'];

const TAB_ITEMS: Array<{ key: MedicoLegalTab; label: string }> = [
  { key: 'crosswalk', label: 'Law Lookup' },
  { key: 'mhca', label: 'MHCA 2017 Steps' },
  { key: 'ideas', label: 'IDEAS Calculator' },
  { key: 'cpg', label: 'IPS Guidelines' },
];

function parseTabParam(raw: string | null): MedicoLegalTab {
  if (raw && VALID_TABS.includes(raw as MedicoLegalTab)) {
    return raw as MedicoLegalTab;
  }
  return 'crosswalk';
}

export function MedicoLegalClient() {
  const { kbVersion } = useKbReady();
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabFromUrl = parseTabParam(searchParams.get('tab'));
  const [activeTab, setActiveTab] = useState<MedicoLegalTab>(tabFromUrl);
  const [loading, setLoading] = useState(true);

  const [statutes, setStatutes] = useState<StatuteCrosswalkCard[]>([]);
  const [mhcaFlows, setMhcaFlows] = useState<MhcaFlowCard[]>([]);
  const [ipsCpgs, setIpsCpgs] = useState<IpsCpgBrief[]>([]);
  const [ideasAssessments, setIdeasAssessments] = useState<
    IdeasAssessmentRecord[]
  >([]);
  const [annotations, setAnnotations] = useState<StudyAnnotationRecord[]>([]);

  useEffect(() => {
    setActiveTab(parseTabParam(searchParams.get('tab')));
  }, [searchParams]);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [
          loadedStatutes,
          loadedFlows,
          loadedCpgs,
          loadedAssessments,
          loadedAnnotations,
        ] = await Promise.all([
          legalRepo.listStatutes(),
          legalRepo.listMhcaFlows(),
          legalRepo.listIpsCpgs(),
          legalRepo.listIdeasAssessments(),
          annotationsRepo.listAllAnnotations(),
        ]);

        if (!active) return;
        setStatutes(loadedStatutes);
        setMhcaFlows(loadedFlows);
        setIpsCpgs(loadedCpgs);
        setIdeasAssessments(loadedAssessments);
        setAnnotations(loadedAnnotations);
      } catch {
        // Keep calm empty UI if local storage read fails.
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [kbVersion]);

  const annotationsByKey = useMemo(() => {
    const map = new Map<string, StudyAnnotationRecord>();
    for (const record of annotations) {
      map.set(`${record.entityType}:${record.entityId}`, record);
    }
    return map;
  }, [annotations]);

  const refreshAnnotations = useCallback(async () => {
    try {
      const loadedAnnotations = await annotationsRepo.listAllAnnotations();
      setAnnotations(loadedAnnotations);
    } catch {
      // Preserve existing annotations if local read fails.
    }
  }, []);

  const handleSelectTab = (next: MedicoLegalTab) => {
    setActiveTab(next);
    router.replace(`/medico-legal/?tab=${next}`, { scroll: false });
    if (next === 'crosswalk') {
      void refreshAnnotations();
    }
  };

  const handlePriorityChange = (
    entityType: StudyEntityType,
    entityId: string,
    nextPriority: StudyPriorityLevel,
  ) => {
    setAnnotations((prev) => {
      const targetId = `${entityType}:${entityId}`;
      const existingIndex = prev.findIndex((item) => item.id === targetId);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          priority: nextPriority,
        };
        return updated;
      }

      const nowIso = new Date().toISOString();
      return [
        ...prev,
        {
          id: targetId,
          schemaVersion: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          syncStatus: 'pending',
          serverVersion: 0,
          deviceId: 'local',
          entityType,
          entityId,
          priority: nextPriority,
          highlights: [],
          personalTips: [],
        },
      ];
    });
  };

  return (
    <AppShell
      activeNav="legal"
      title="Indian Laws, MHCA & IDEAS"
      subtitle="Compare New Law (2023) with Old Law, walk through MHCA 2017 pathways, score IDEAS disability, and revise IPS guidelines offline."
    >
      {/* 4-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Medico-legal sections"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 sm:inline-flex sm:w-fit"
      >
        {TAB_ITEMS.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleSelectTab(tab.key)}
              className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold transition-colors sm:text-sm ${
                selected
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Loading legal guides and guidelines...
        </div>
      ) : activeTab === 'crosswalk' ? (
        <StatuteCrosswalkTab
          statutes={statutes}
          annotationsByKey={annotationsByKey}
          onPriorityChange={handlePriorityChange}
          onRefreshAnnotations={() => {
            void refreshAnnotations();
          }}
        />
      ) : activeTab === 'mhca' ? (
        <MhcaFlowsTab
          flows={mhcaFlows}
          onPriorityChange={handlePriorityChange}
        />
      ) : activeTab === 'ideas' ? (
        <IdeasCalculatorTab
          savedAssessments={ideasAssessments}
          onAssessmentsChange={setIdeasAssessments}
        />
      ) : (
        <IpsCpgTab
          briefs={ipsCpgs}
          onPriorityChange={handlePriorityChange}
        />
      )}
    </AppShell>
  );
}
