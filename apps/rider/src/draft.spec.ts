import { describe, expect, it } from 'vitest';
import { bareBase64, changeDraft, draftOf, dropDraft, proofBody } from './draft';

describe('what the rider fills in at the door', () => {
  it('has no proof to send until the chosen kind is ready', () => {
    const photo = { kind: 'PHOTO' as const, base64: 'abc', contentType: 'image/jpeg', at: '2026-12-07T03:00:00.000Z' };
    expect(proofBody(draftOf('a'))).toBeNull();
    expect(proofBody(changeDraft('a', { photo }))).toEqual({ kind: 'PHOTO', fileBase64: 'abc', contentType: 'image/jpeg' });
    expect(proofBody(changeDraft('a', { kind: 'SIGNATURE' }))).toBeNull();
    expect(proofBody(changeDraft('a', { kind: 'OTP', code: '830' }))).toBeNull();
    expect(proofBody(changeDraft('a', { code: '8301' }))).toEqual({ kind: 'OTP', code: '8301' });
  });

  it('keeps stops apart and forgets a finished one', () => {
    changeDraft('b', { cash: '500' });
    expect(draftOf('c').cash).toBe('');
    dropDraft('b');
    expect(draftOf('b').cash).toBe('');
  });

  it('reads a data link or plain base64', () => {
    expect(bareBase64('data:image/png;base64,QUJD')).toBe('QUJD');
    expect(bareBase64('QU\nJD')).toBe('QUJD');
  });
});
