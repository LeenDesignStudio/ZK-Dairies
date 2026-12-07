import { Platform } from 'react-native';

type LocalAuth = {
  isEnrolledAsync: () => Promise<boolean>;
  authenticateAsync: (options: { promptMessage: string }) => Promise<{ success: boolean }>;
};

/** Confirms with the device biometric prompt. Web and a device without biometrics return false so the PIN is used. */
export async function deviceConfirmed(prompt: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  try {
    const native = (await import('expo-local-authentication')) as LocalAuth;
    const enrolled = await native.isEnrolledAsync();
    if (!enrolled) {
      return false;
    }
    const result = await native.authenticateAsync({ promptMessage: prompt });
    return result.success;
  } catch {
    return false;
  }
}
