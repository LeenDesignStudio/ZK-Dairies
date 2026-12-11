import { Platform } from 'react-native';
import { request } from './api';
import { readSession } from './session';
import { deviceStore } from './store';
import { startTracking } from './track';

type Point = { lat: number; lng: number };

async function phonePoint(): Promise<Point | null> {
  const Location = await import('expo-location');
  const position = await Location.getCurrentPositionAsync({});
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

function browserPoint(): Promise<Point | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  });
}

/**
 * Turns on location sharing and opens the shift at the rider's position.
 * Resolves false when location was not allowed, so the shift stays closed.
 */
export async function openShift(title: string, body: string): Promise<boolean> {
  const tracked = await startTracking(title, body);
  if (Platform.OS !== 'web' && !tracked) {
    return false;
  }
  const point = tracked ? await phonePoint() : await browserPoint();
  if (!point) {
    return false;
  }
  const session = await readSession(deviceStore());
  await request('/run/shift', 'POST', session?.accessToken, {
    action: 'start',
    lat: point.lat,
    lng: point.lng,
  });
  return true;
}
