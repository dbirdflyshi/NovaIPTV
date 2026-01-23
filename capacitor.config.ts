import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dbirdflyshi.novaiptv',
  appName: 'Nova IPTV',
  webDir: 'out/renderer',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
