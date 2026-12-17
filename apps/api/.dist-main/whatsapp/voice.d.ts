import { type MessageKey } from '@zk/i18n';
/** English, Urdu script, or Urdu typed in Latin letters. */
export type Voice = 'en' | 'ur' | 'roman';
/** Every line has an English, an Urdu, and a Roman Urdu wording. */
export type ChatKey = MessageKey extends infer Key ? (Key extends `chat.roman.${infer Rest}` ? Rest : never) : never;
export declare function voiceOf(body: string, language: 'EN' | 'UR'): Voice;
export declare function say(voice: Voice, key: ChatKey, values?: Record<string, string>): string;
/** Whole rupees in a chat, unless there is a fraction to show. */
export declare function rupees(paisa: number, voice: Voice): string;
export declare function invoiceRef(number: number): string;
export declare function ticketRef(number: number): string;
export declare function receiptRef(number: number): string;
//# sourceMappingURL=voice.d.ts.map