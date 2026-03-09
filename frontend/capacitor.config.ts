import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nourison.helpdesk',
  appName: 'Nourison-Home Workspace',
  webDir: 'dist',
  server: {
    // For development, uncomment to point at your dev server:
    // url: 'http://YOUR_DEV_MACHINE_IP:5173',
    // cleartext: true,
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#2563eb',
      showSpinner: false,
    },
  },
};

export default config;
