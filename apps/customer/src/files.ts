import * as ImagePicker from 'expo-image-picker';
import { Linking } from 'react-native';
import { apiBase } from './api';
import { fileLink } from './client';

export type Picked = { base64: string; contentType: string; uri: string };

/** Asks for one picture and shrinks it, so it fits the upload limit. Null when the customer backs out. */
export async function pickPhoto(square = false): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: square, aspect: [1, 1], quality: 0.5, base64: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) {
    return null;
  }
  return { base64: asset.base64, contentType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg', uri: asset.uri };
}

export async function openFile(kind: 'invoice' | 'statement' | 'receipt', id: string): Promise<void> {
  const { path } = await fileLink(kind, id);
  await Linking.openURL(`${apiBase()}${path}`);
}
