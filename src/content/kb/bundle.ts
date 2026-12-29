import type { KbBundle } from '@/domain/kb/schemas';
import manifest from './manifest.json';
import paper1 from './pyqs/paper-1.json';
import paper2 from './pyqs/paper-2.json';
import paper3 from './pyqs/paper-3.json';
import paper4 from './pyqs/paper-4.json';
import osceStations from './osce/stations.json';
import statuteCards from './legal/statutes-crosswalk.json';
import mhcaFlows from './legal/mhca-flows.json';
import ipsCpgs from './legal/ips-cpgs.json';
import wardCards from './ward-cards/ward-cards.json';
import videos from './videos/videos.json';

export const KB_BUNDLE: KbBundle = {
  manifest,
  pyqs: [...paper1, ...paper2, ...paper3, ...paper4],
  osceStations,
  statuteCards,
  mhcaFlows,
  ipsCpgs,
  wardCards,
  videos,
} as KbBundle;
