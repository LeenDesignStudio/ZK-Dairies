import type { ExpoConfig } from 'expo/config';
import { appVariant, bundleId } from '../../packages/mobile-ui/bundle.js';

const variant = appVariant(process.env.APP_ENV);
const id = bundleId('rider', variant);

const config: ExpoConfig = {
  name: variant === 'production' ? 'ZK Rider' : `ZK Rider (${variant})`,
  slug: 'zk-rider',
  scheme: 'zk-rider',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  android: { package: id },
  ios: { bundleIdentifier: id },
  plugins: [
    'expo-router',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'ZK Rider collects location during a shift so dispatch can see the route. Location stops when the shift ends.',
        isAndroidForegroundServiceEnabled: true,
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001',
  },
};

export default config;
