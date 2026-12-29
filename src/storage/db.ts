import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  PyqFrequencyTier,
  PyqPaper,
  StudyPriorityLevel,
} from '@/domain/analytics/pyq-analysis';
import type {
  IdeasComputedResult,
  IdeasInput,
} from '@/domain/ideas/calculator';
import type {
  LegalCard,
  OsceBucket,
  OsceStation,
  PyqQuestion,
  VideoLesson,
  WardCard,
} from '@/domain/kb/schemas';
import type { ResidencyTrack } from '@/domain/scoring/nbems';
import type { LeitnerBox } from '@/domain/srs/scheduler';
import type { PersistedTimerAnchor } from '@/domain/timer/clock';
import type { SyncEnvelope, SyncOutboxItem } from './sync-envelope';
import { createId } from './uuid';

export const DB_NAME = 'dnb_psych_v1';
export const DB_VERSION = 2;

export type KbMetaKey =
  | 'installedKbVersion'
  | 'hydratedAt'
  | 'deviceId'
  | 'lastBackupAt';

export interface KbMetaRecord {
  key: KbMetaKey;
  value: string | number;
}

export interface UserProfileRecord extends SyncEnvelope {
  id: 'default';
  track: ResidencyTrack;
  joiningDateIso: string | null;
  targetSession: 'June' | 'December' | null;
  themePreference: 'system' | 'light' | 'dark';
}

export interface PyqAttemptRecord extends SyncEnvelope {
  pyqId: string;
  status: 'draft' | 'graded';
  subpartDrafts: Record<string, string>;
  checkedRubricIds: string[];
  sectionScores: Record<string, number>;
  scoreAwarded: number;
  elapsedSec: number;
}

export interface OsceStationAttempt {
  stationId: string;
  checkedRubricIds: string[];
  scoreAwarded: number;
  elapsedSec?: number;
  expired?: boolean;
  completedAt?: string;
}

export interface OsceSessionRecord extends SyncEnvelope {
  mode: 'sprint_1' | 'mini_circuit_5' | 'full_circuit_20';
  stationIds: string[];
  currentIndex: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  attemptsByStationId: Record<string, OsceStationAttempt>;
  totalScore: number;
  maxScore: number;
}

export interface WardCardStateRecord extends SyncEnvelope {
  cardId: string;
  /** Numeric 0 | 1 flag (never boolean) for iOS Safari / WebKit IDB index safety */
  bookmarkedFlag: 0 | 1;
  leitnerBox: LeitnerBox;
  dueAtIso: string | null;
  lastReviewedAt: string | null;
}

export interface IdeasAssessmentRecord extends SyncEnvelope {
  caseLabel: string;
  input: IdeasInput;
  result: IdeasComputedResult;
}

export type StudyEntityType =
  | 'pyq'
  | 'osce'
  | 'statute'
  | 'mhca'
  | 'cpg'
  | 'ward';

export type HighlightColor = 'sage' | 'amber' | 'lavender';

export interface StudyHighlight {
  id: string;
  blockKey: string;
  snippet: string;
  color: HighlightColor;
  createdAt: string;
}

export interface StudyAnnotationRecord extends SyncEnvelope {
  entityType: StudyEntityType;
  entityId: string;
  priority: StudyPriorityLevel;
  highlights: StudyHighlight[];
  personalTips: string[];
}

export interface VideoProgressRecord extends SyncEnvelope {
  videoId: string;
  /** Numeric 0 | 1 flag (never boolean) for iOS Safari / WebKit IDB index safety */
  watchedFlag: 0 | 1;
  watchedAt: string | null;
  quizAttemptsCount: number;
  lastQuizAnswers: Record<string, number>;
  bestScore: number;
  lastScore: number;
  totalQuestions: number;
  /** Numeric 0 | 1 flag (never boolean) for iOS Safari / WebKit IDB index safety */
  quizPassedFlag: 0 | 1;
  lastQuizAt: string | null;
}

export interface CustomVideoRecord extends SyncEnvelope {
  entityKey: string;
  youtubeId: string;
  title: string;
  /** Numeric 0 | 1 flag (never boolean) for iOS Safari / WebKit IDB index safety */
  watchedFlag: 0 | 1;
  watchedAt: string | null;
  reflectionNote: string | null;
}

export interface DnbPsychDbSchema extends DBSchema {
  kb_meta: {
    key: KbMetaKey;
    value: KbMetaRecord;
  };
  kb_pyqs: {
    key: string;
    value: PyqQuestion;
    indexes: {
      by_paper: PyqPaper;
      by_frequency: PyqFrequencyTier;
    };
  };
  kb_osce_stations: {
    key: string;
    value: OsceStation;
    indexes: {
      by_bucket: OsceBucket;
    };
  };
  kb_legal_cards: {
    key: string;
    value: LegalCard;
    indexes: {
      by_kind: LegalCard['kind'];
    };
  };
  kb_ward_cards: {
    key: string;
    value: WardCard;
    indexes: {
      by_category: WardCard['category'];
    };
  };
  kb_videos: {
    key: string;
    value: VideoLesson;
    indexes: {
      by_category: VideoLesson['category'];
    };
  };
  user_profile: {
    key: string;
    value: UserProfileRecord;
  };
  pyq_attempts: {
    key: string;
    value: PyqAttemptRecord;
    indexes: {
      by_pyq_id: string;
      by_updated_at: string;
      by_status: 'draft' | 'graded';
    };
  };
  osce_sessions: {
    key: string;
    value: OsceSessionRecord;
    indexes: {
      by_status: OsceSessionRecord['status'];
      by_updated_at: string;
    };
  };
  ward_card_state: {
    key: string;
    value: WardCardStateRecord;
    indexes: {
      by_bookmarked_flag: 0 | 1;
      by_due_at: string;
    };
  };
  ideas_assessments: {
    key: string;
    value: IdeasAssessmentRecord;
    indexes: {
      by_updated_at: string;
    };
  };
  study_annotations: {
    key: string;
    value: StudyAnnotationRecord;
    indexes: {
      by_entity_type: StudyEntityType;
      by_priority: StudyPriorityLevel;
      by_updated_at: string;
    };
  };
  active_timers: {
    key: string;
    value: PersistedTimerAnchor;
  };
  sync_outbox: {
    key: string;
    value: SyncOutboxItem;
    indexes: {
      by_updated_at: string;
    };
  };
  video_progress: {
    key: string;
    value: VideoProgressRecord;
    indexes: {
      by_watched_flag: 0 | 1;
      by_updated_at: string;
    };
  };
  custom_videos: {
    key: string;
    value: CustomVideoRecord;
    indexes: {
      by_entity_key: string;
      by_watched_flag: 0 | 1;
      by_updated_at: string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<DnbPsychDbSchema>> | null = null;
let cachedDb: IDBPDatabase<DnbPsychDbSchema> | null = null;

function createStores(db: IDBPDatabase<DnbPsychDbSchema>): void {
  if (!db.objectStoreNames.contains('kb_meta')) {
    db.createObjectStore('kb_meta', { keyPath: 'key' });
  }
  if (!db.objectStoreNames.contains('kb_pyqs')) {
    const store = db.createObjectStore('kb_pyqs', { keyPath: 'id' });
    store.createIndex('by_paper', 'paper');
    store.createIndex('by_frequency', 'frequencyTier');
  }
  if (!db.objectStoreNames.contains('kb_osce_stations')) {
    const store = db.createObjectStore('kb_osce_stations', { keyPath: 'id' });
    store.createIndex('by_bucket', 'bucket');
  }
  if (!db.objectStoreNames.contains('kb_legal_cards')) {
    const store = db.createObjectStore('kb_legal_cards', { keyPath: 'id' });
    store.createIndex('by_kind', 'kind');
  }
  if (!db.objectStoreNames.contains('kb_ward_cards')) {
    const store = db.createObjectStore('kb_ward_cards', { keyPath: 'id' });
    store.createIndex('by_category', 'category');
  }
  if (!db.objectStoreNames.contains('user_profile')) {
    db.createObjectStore('user_profile', { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains('pyq_attempts')) {
    const store = db.createObjectStore('pyq_attempts', { keyPath: 'id' });
    store.createIndex('by_pyq_id', 'pyqId');
    store.createIndex('by_updated_at', 'updatedAt');
    store.createIndex('by_status', 'status');
  }
  if (!db.objectStoreNames.contains('osce_sessions')) {
    const store = db.createObjectStore('osce_sessions', { keyPath: 'id' });
    store.createIndex('by_status', 'status');
    store.createIndex('by_updated_at', 'updatedAt');
  }
  if (!db.objectStoreNames.contains('ward_card_state')) {
    const store = db.createObjectStore('ward_card_state', {
      keyPath: 'cardId',
    });
    store.createIndex('by_bookmarked_flag', 'bookmarkedFlag');
    store.createIndex('by_due_at', 'dueAtIso');
  }
  if (!db.objectStoreNames.contains('ideas_assessments')) {
    const store = db.createObjectStore('ideas_assessments', { keyPath: 'id' });
    store.createIndex('by_updated_at', 'updatedAt');
  }
  if (!db.objectStoreNames.contains('study_annotations')) {
    const store = db.createObjectStore('study_annotations', { keyPath: 'id' });
    store.createIndex('by_entity_type', 'entityType');
    store.createIndex('by_priority', 'priority');
    store.createIndex('by_updated_at', 'updatedAt');
  }
  if (!db.objectStoreNames.contains('active_timers')) {
    db.createObjectStore('active_timers', { keyPath: 'sessionId' });
  }
  if (!db.objectStoreNames.contains('sync_outbox')) {
    const store = db.createObjectStore('sync_outbox', {
      keyPath: 'outboxKey',
    });
    store.createIndex('by_updated_at', 'updatedAt');
  }
  if (!db.objectStoreNames.contains('kb_videos')) {
    const store = db.createObjectStore('kb_videos', { keyPath: 'id' });
    store.createIndex('by_category', 'category');
  }
  if (!db.objectStoreNames.contains('video_progress')) {
    const store = db.createObjectStore('video_progress', {
      keyPath: 'videoId',
    });
    store.createIndex('by_watched_flag', 'watchedFlag');
    store.createIndex('by_updated_at', 'updatedAt');
  }
  if (!db.objectStoreNames.contains('custom_videos')) {
    const store = db.createObjectStore('custom_videos', { keyPath: 'id' });
    store.createIndex('by_entity_key', 'entityKey');
    store.createIndex('by_watched_flag', 'watchedFlag');
    store.createIndex('by_updated_at', 'updatedAt');
  }
}

export function getDb(): Promise<IDBPDatabase<DnbPsychDbSchema>> {
  if (typeof window === 'undefined' && typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('IndexedDB is unavailable outside a browser environment.'),
    );
  }
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('IndexedDB is not supported in this runtime.'),
    );
  }

  if (!dbPromise) {
    dbPromise = openDB<DnbPsychDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        createStores(db);
      },
      blocking() {
        cachedDb?.close();
        cachedDb = null;
        dbPromise = null;
      },
    })
      .then((db) => {
        cachedDb = db;
        return db;
      })
      .catch((err) => {
        dbPromise = null;
        cachedDb = null;
        throw err;
      });
  }

  return dbPromise;
}

export function closeDb(): void {
  cachedDb?.close();
  cachedDb = null;
  dbPromise = null;
}

export async function ensureDeviceId(
  db?: IDBPDatabase<DnbPsychDbSchema>,
): Promise<string> {
  const database = db ?? (await getDb());
  const existing = await database.get('kb_meta', 'deviceId');
  if (existing && typeof existing.value === 'string' && existing.value.length > 0) {
    return existing.value;
  }

  const deviceId = createId();
  await database.put('kb_meta', { key: 'deviceId', value: deviceId });
  return deviceId;
}
