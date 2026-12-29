import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.dnbpsychiatry.prep',
  appName: 'DNB Psychiatry',
  webDir: 'out',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F6F8F6',
  },
};

export default config;
