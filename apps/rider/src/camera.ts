import { Platform } from 'react-native';
import { bareBase64, type Proof } from './draft';

/** The server accepts pictures up to 2 MB. */
export const MAX_PHOTO_BYTES = 2_000_000;

export type Shot = { state: 'ok'; photo: Proof } | { state: 'denied' | 'cancelled' | 'large' };

/** Opens the phone's own camera. In a browser it opens the file picker, which is the camera on a phone browser. */
export async function takePhoto(): Promise<Shot> {
  const taken = Platform.OS === 'web' ? await pickFile() : await openCamera();
  if (taken === 'denied' || taken === 'cancelled') {
    return { state: taken };
  }
  if (taken.base64.length * 0.75 > MAX_PHOTO_BYTES) {
    return { state: 'large' };
  }
  return { state: 'ok', photo: { kind: 'PHOTO', ...taken, at: new Date().toISOString() } };
}

type Taken = { base64: string; contentType: string };

async function openCamera(): Promise<Taken | 'denied' | 'cancelled'> {
  const picker = await import('expo-image-picker');
  const permission = await picker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return 'denied';
  }
  const shot = await picker.launchCameraAsync({ base64: true, quality: 0.3 });
  const base64 = shot.canceled ? null : shot.assets[0]?.base64;
  return base64 ? { base64, contentType: 'image/jpeg' } : 'cancelled';
}

function pickFile(): Promise<Taken | 'cancelled'> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.setAttribute('capture', 'environment');
    input.oncancel = () => resolve('cancelled');
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve('cancelled');
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => resolve('cancelled');
      reader.onload = () => resolve({ base64: bareBase64(typeof reader.result === 'string' ? reader.result : ''), contentType: file.type });
      reader.readAsDataURL(file);
    };
    input.click();
  });
}
