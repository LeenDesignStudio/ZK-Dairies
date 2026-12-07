import { Platform } from 'react-native';
import { request } from './api';
import { readSession } from './session';
import { deviceStore } from './store';

export const LOCATION_TASK = 'zk-rider-location';
const GAP_MS = 45_000;

type Point = { coords: { latitude: number; longitude: number } };

const ready: Promise<void> =
  Platform.OS === 'web'
    ? Promise.resolve()
    : import('expo-task-manager')
        .then((tasks) => {
          if (tasks.isTaskDefined(LOCATION_TASK)) {
            return;
          }
          tasks.defineTask(LOCATION_TASK, async ({ data, error }) => {
            if (error) {
              return;
            }
            const locations = (data as { locations?: Point[] } | undefined)?.locations;
            const point = locations?.[0];
            const session = await readSession(deviceStore());
            if (!point || !session) {
              return;
            }
            await request('/run/location', 'POST', session.accessToken, {
              lat: point.coords.latitude,
              lng: point.coords.longitude,
            }).catch(() => undefined);
          });
        })
        .then(() => undefined);

/** Starts a foreground location service. Web has no background service, so this returns false. */
export async function startTracking(title: string, body: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  await ready;
  const Location = await import('expo-location');
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    return false;
  }
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
  if (!running) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: GAP_MS,
      distanceInterval: 0,
      foregroundService: { notificationTitle: title, notificationBody: body },
    });
  }
  return true;
}

export async function stopTracking(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  try {
    await ready;
    const Location = await import('expo-location');
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    return;
  }
}
