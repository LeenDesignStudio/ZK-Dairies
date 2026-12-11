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
  ios: { bundleIdentifier: id, supportsTablet: true },
  android: {
    package: id,
    // Google Maps on Android needs a key in release builds. Expo Go supplies its own.
    ...(process.env.GOOGLE_MAPS_ANDROID_KEY ? { config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } } } : {}),
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: ['expo-router'],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001',
  },
};

export default config;
