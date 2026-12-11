import { Platform, Share } from 'react-native';

/** Saves text as a file on the web; on a phone it opens the share sheet with the text. */
export async function saveText(text: string, name: string, type: string): Promise<void> {
  if (Platform.OS === 'web' && 'document' in globalThis && 'URL' in globalThis) {
    const scope = globalThis as unknown as {
      document: {
        createElement: (tag: string) => { href: string; download: string; click: () => void };
      };
      URL: { createObjectURL: (blob: Blob) => string; revokeObjectURL: (url: string) => void };
    };
    const blob = new Blob([text], { type });
    const url = scope.URL.createObjectURL(blob);
    const link = scope.document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    scope.URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ title: name, message: text });
}
