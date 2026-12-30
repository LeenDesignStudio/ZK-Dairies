import type { Language } from './client';

export type Draft = { signUpToken: string; phone: string; name: string; email: string; language: Language; referralCode?: string };

/** What a new customer typed so far. It lives only while the app is open and is never written to the phone. */
let draft: Draft | null = null;

export function readDraft(): Draft | null {
  return draft;
}

export function writeDraft(next: Draft | null): void {
  draft = next;
}

/** What to show on the "outside our area" screen. */
let outside: { text: string; area: string } | null = null;

export function readOutside(): { text: string; area: string } | null {
  return outside;
}

export function writeOutside(next: { text: string; area: string }): void {
  outside = next;
}
