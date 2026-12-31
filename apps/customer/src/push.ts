import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { forgetDevice, registerDevice } from './client';
import { deviceStore } from './store';

const TOKEN_KEY = 'zk.customer.push';

// Show delivery and wallet alerts as banners even while the app is open.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const id = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

/**
 * Ask once for permission and tell the API where to push. Quietly does nothing on the web,
 * on simulators, without an EAS project id, or when the customer says no.
 */
export async function enablePush(): Promise<void> {
  const id = projectId();
  if (Platform.OS === 'web' || !Device.isDevice || !id) {
    return;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Deliveries and wallet', importance: Notifications.AndroidImportance.HIGH });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') {
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  await registerDevice({ token, platform: Platform.OS === 'ios' ? 'ios' : 'android', deviceId: Device.osInternalBuildId ?? undefined });
  await deviceStore().set(TOKEN_KEY, token);
}

/** On sign-out: stop pushing to this phone. Never blocks signing out. */
export async function disablePush(): Promise<void> {
  const store = deviceStore();
  const token = await store.get(TOKEN_KEY);
  if (!token) {
    return;
  }
  await forgetDevice(token).catch(() => undefined);
  await store.remove(TOKEN_KEY);
}
