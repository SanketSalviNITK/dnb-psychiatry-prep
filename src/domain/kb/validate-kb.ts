import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  IpsCpgSchema,
  KbManifestSchema,
  MhcaFlowSchema,
  OsceStationSchema,
  PyqQuestionSchema,
  StatuteCrosswalkSchema,
  VideoLessonSchema,
  WardCardSchema,
} from './schemas';

const KB_ROOT = path.resolve(process.cwd(), 'src', 'content', 'kb');

function readJsonFile(relativePath: string): unknown {
  const fullPath = path.join(KB_ROOT, relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing KB file: ${relativePath}`);
  }
  const raw = fs.readFileSync(fullPath, 'utf8');
  return JSON.parse(raw) as unknown;
}

function assertUniqueIds(
  label: string,
  items: Array<{ id: string }>,
  seen?: Set<string>,
): void {
  const bucket = seen ?? new Set<string>();
  for (const item of items) {
    if (bucket.has(item.id)) {
      throw new Error(`Duplicate ID "${item.id}" detected in ${label}`);
    }
    bucket.add(item.id);
  }
}

function main(): void {
  const errors: string[] = [];

  const manifestResult = KbManifestSchema.safeParse(readJsonFile('manifest.json'));
  if (!manifestResult.success) {
    console.error('manifest.json validation failed:', manifestResult.error.format());
    process.exit(1);
  }
  const manifest = manifestResult.data;

  const pyqFiles = [
    'pyqs/paper-1.json',
    'pyqs/paper-2.json',
    'pyqs/paper-3.json',
    'pyqs/paper-4.json',
  ];
  const expectedPapers = ['Paper I', 'Paper II', 'Paper III', 'Paper IV'] as const;

  const pyqArraySchema = z.array(PyqQuestionSchema);
  const allPyqs: z.infer<typeof pyqArraySchema> = [];
  for (let i = 0; i < pyqFiles.length; i += 1) {
    const file = pyqFiles[i];
    const parsed = pyqArraySchema.safeParse(readJsonFile(file));
    if (!parsed.success) {
      errors.push(`${file}: ${JSON.stringify(parsed.error.issues, null, 2)}`);
      continue;
    }
    for (const q of parsed.data) {
      if (q.paper !== expectedPapers[i]) {
        errors.push(`${file} (${q.id}): expected paper "${expectedPapers[i]}", got "${q.paper}"`);
      }
      const computedPattern = q.subparts.map((s) => s.marks).join('+');
      if (q.subpartPattern !== 'other' && computedPattern !== q.subpartPattern) {
        errors.push(
          `${file} (${q.id}): subpartPattern "${q.subpartPattern}" does not match actual marks "${computedPattern}"`,
        );
      }
      if (q.sessionRef !== `Representative NBEMS-pattern prompt (${q.paper})`) {
        errors.push(
          `${file} (${q.id}): sessionRef must be "Representative NBEMS-pattern prompt (${q.paper})"`,
        );
      }
      if (q.editorial.confidenceTier === 'VERIFIED_PRIMARY') {
        errors.push(
          `${file} (${q.id}): representative PYQ prompts must not use confidenceTier "VERIFIED_PRIMARY"`,
        );
      }
    }
    allPyqs.push(...parsed.data);
  }

  const osceResult = z.array(OsceStationSchema).safeParse(readJsonFile('osce/stations.json'));
  if (!osceResult.success) {
    errors.push(`osce/stations.json: ${JSON.stringify(osceResult.error.issues, null, 2)}`);
  }
  const allOsce = osceResult.success ? osceResult.data : [];
  for (const station of allOsce) {
    if (station.editorial.confidenceTier === 'VERIFIED_PRIMARY') {
      errors.push(
        `osce/stations.json (${station.id}): representative OSCE stations must not use confidenceTier "VERIFIED_PRIMARY"`,
      );
    }
  }

  const statuteResult = z
    .array(StatuteCrosswalkSchema)
    .safeParse(readJsonFile('legal/statutes-crosswalk.json'));
  if (!statuteResult.success) {
    errors.push(
      `legal/statutes-crosswalk.json: ${JSON.stringify(statuteResult.error.issues, null, 2)}`,
    );
  }
  const allStatutes = statuteResult.success ? statuteResult.data : [];

  const mhcaResult = z
    .array(MhcaFlowSchema)
    .safeParse(readJsonFile('legal/mhca-flows.json'));
  if (!mhcaResult.success) {
    errors.push(`legal/mhca-flows.json: ${JSON.stringify(mhcaResult.error.issues, null, 2)}`);
  }
  const allMhca = mhcaResult.success ? mhcaResult.data : [];

  const cpgResult = z.array(IpsCpgSchema).safeParse(readJsonFile('legal/ips-cpgs.json'));
  if (!cpgResult.success) {
    errors.push(`legal/ips-cpgs.json: ${JSON.stringify(cpgResult.error.issues, null, 2)}`);
  }
  const allCpgs = cpgResult.success ? cpgResult.data : [];

  const wardResult = z
    .array(WardCardSchema)
    .safeParse(readJsonFile('ward-cards/ward-cards.json'));
  if (!wardResult.success) {
    errors.push(`ward-cards/ward-cards.json: ${JSON.stringify(wardResult.error.issues, null, 2)}`);
  }
  const allWard = wardResult.success ? wardResult.data : [];

  const videoResult = z
    .array(VideoLessonSchema)
    .safeParse(readJsonFile('videos/videos.json'));
  if (!videoResult.success) {
    errors.push(`videos/videos.json: ${JSON.stringify(videoResult.error.issues, null, 2)}`);
  }
  const allVideos = videoResult.success ? videoResult.data : [];

  if (allVideos.length !== 15) {
    errors.push(`videos/videos.json: expected exactly 15 video lessons, found ${allVideos.length}`);
  }

  const validEntityIds = new Set<string>([
    ...allPyqs.map((item) => item.id),
    ...allOsce.map((item) => item.id),
    ...allStatutes.map((item) => item.id),
    ...allMhca.map((item) => item.id),
    ...allCpgs.map((item) => item.id),
    ...allWard.map((item) => item.id),
  ]);
  const seenYoutubeIds = new Set<string>();
  for (const video of allVideos) {
    if (video.editorial.confidenceTier === 'VERIFIED_PRIMARY') {
      errors.push(
        `videos/videos.json (${video.id}): video lessons must not use confidenceTier "VERIFIED_PRIMARY"`,
      );
    }
    if (seenYoutubeIds.has(video.youtubeId)) {
      errors.push(
        `videos/videos.json (${video.id}): duplicate youtubeId "${video.youtubeId}"`,
      );
    }
    seenYoutubeIds.add(video.youtubeId);
    for (const linkedId of video.linkedEntityIds) {
      if (!validEntityIds.has(linkedId)) {
        errors.push(
          `videos/videos.json (${video.id}): linkedEntityId "${linkedId}" does not exist in KB collections`,
        );
      }
    }
  }

  // Duplicate ID checks (legal kinds share one IndexedDB store `kb_legal_cards`)
  try {
    assertUniqueIds('pyqs', allPyqs);
    assertUniqueIds('osceStations', allOsce);
    const legalIds = new Set<string>();
    assertUniqueIds('statuteCards', allStatutes, legalIds);
    assertUniqueIds('mhcaFlows', allMhca, legalIds);
    assertUniqueIds('ipsCpgs', allCpgs, legalIds);
    assertUniqueIds('wardCards', allWard);
    assertUniqueIds('videos', allVideos);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  // Manifest count reconciliation
  const actualCounts = {
    pyqs: allPyqs.length,
    osceStations: allOsce.length,
    statuteCards: allStatutes.length,
    mhcaFlows: allMhca.length,
    ipsCpgs: allCpgs.length,
    wardCards: allWard.length,
    videoLessons: allVideos.length,
  };

  for (const [key, expected] of Object.entries(manifest.counts)) {
    const actual = actualCounts[key as keyof typeof actualCounts];
    if (actual !== expected) {
      errors.push(`manifest.counts.${key}: expected ${expected}, found ${actual}`);
    }
  }

  // Bucket balance check for OSCE
  const bucketCounts = new Map<string, number>();
  for (const s of allOsce) {
    bucketCounts.set(s.bucket, (bucketCounts.get(s.bucket) ?? 0) + 1);
  }

  // Category balance check for Ward Cards
  const wardCategoryCounts = new Map<string, number>();
  for (const c of allWard) {
    wardCategoryCounts.set(c.category, (wardCategoryCounts.get(c.category) ?? 0) + 1);
  }

  if (errors.length > 0) {
    console.error(`KB validation FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`- ${err}`);
    }
    process.exit(1);
  }

  const total =
    actualCounts.pyqs +
    actualCounts.osceStations +
    actualCounts.statuteCards +
    actualCounts.mhcaFlows +
    actualCounts.ipsCpgs +
    actualCounts.wardCards +
    actualCounts.videoLessons;

  console.log(`KB validation PASSED (kbVersion=${manifest.kbVersion}, publishedAt=${manifest.publishedAt}, total=${total})`);
  console.log(`  PYQs: ${actualCounts.pyqs}`);
  console.log(
    `  OSCE Stations: ${actualCounts.osceStations} (${Array.from(bucketCounts.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')})`,
  );
  console.log(`  Statute Crosswalk Cards: ${actualCounts.statuteCards}`);
  console.log(`  MHCA Flows: ${actualCounts.mhcaFlows}`);
  console.log(`  IPS 2025 CPG & Program Briefs: ${actualCounts.ipsCpgs}`);
  console.log(
    `  Ward Cards: ${actualCounts.wardCards} (${Array.from(wardCategoryCounts.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')})`,
  );
  console.log(`  Video Lessons: ${actualCounts.videoLessons}`);
}

main();
