import type { ExpoConfig } from 'expo/config';
import { appVariant, bundleId } from '../../packages/mobile-ui/bundle.js';

const variant = appVariant(process.env.APP_ENV);
const id = bundleId('customer', variant);

const config: ExpoConfig = {
  name: variant === 'production' ? 'ZK Premier' : `ZK Premier (${variant})`,
  slug: 'zk-customer',
  scheme: 'zk-customer',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: { bundleIdentifier: id, supportsTablet: true },
  android: {
    package: id,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#FFFFFF' },
    // Google Maps on Android needs a key in release builds. Expo Go supplies its own.
    ...(process.env.GOOGLE_MAPS_ANDROID_KEY ? { config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } } } : {}),
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  plugins: ['expo-router', ['expo-notifications', { color: '#00803A' }]],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001',
    // Push tokens need the EAS project id: run `eas init` once, then set EAS_PROJECT_ID.
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
};

export default config;
