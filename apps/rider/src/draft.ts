/** A proof picture taken at the door. */
export type Proof = { kind: 'PHOTO' | 'SIGNATURE'; base64: string; contentType: string; at: string };

export type ProofKind = Proof['kind'] | 'OTP';

/** What the rider has filled in for one stop. The door, camera, and signature screens share it. */
export type Draft = { kind: ProofKind; photo: Proof | null; signature: Proof | null; code: string; qty: number | null; cash: string; handed: boolean; receipt: boolean };

const EMPTY: Draft = { kind: 'PHOTO', photo: null, signature: null, code: '', qty: null, cash: '', handed: true, receipt: false };

const drafts = new Map<string, Draft>();

export function draftOf(stopId: string): Draft {
  return drafts.get(stopId) ?? EMPTY;
}

export function changeDraft(stopId: string, change: Partial<Draft>): Draft {
  const next = { ...draftOf(stopId), ...change };
  drafts.set(stopId, next);
  return next;
}

export function dropDraft(stopId: string): void {
  drafts.delete(stopId);
}

/** The proof to send, or null while it is still missing. */
export function proofBody(draft: Draft): Record<string, unknown> | null {
  if (draft.kind === 'OTP') {
    return draft.code.length === 4 ? { kind: 'OTP', code: draft.code } : null;
  }
  const proof = draft.kind === 'PHOTO' ? draft.photo : draft.signature;
  return proof ? { kind: proof.kind, fileBase64: proof.base64, contentType: proof.contentType } : null;
}

/** Strips "data:image/png;base64," when it is there. */
export function bareBase64(text: string): string {
  const comma = text.indexOf(',');
  return (text.startsWith('data:') && comma >= 0 ? text.slice(comma + 1) : text).replace(/\s/g, '');
}
