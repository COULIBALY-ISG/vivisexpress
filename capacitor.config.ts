import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vivisexpress.vercel.app',
  appName: 'Vivis Express',
  // TanStack Start renders pages and server functions on Vercel; it does not
  // emit a standalone index.html. Keep its generated static assets in sync and
  // load the deployed app so server-backed flows keep working in the WebView.
  webDir: '.output/public',
  server: {
    url: 'https://vivisexpress.vercel.app',
    cleartext: false,
  },
};

export default config;
