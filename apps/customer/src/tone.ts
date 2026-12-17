import type { Tone } from '@zk/mobile-ui';

const TONES: Record<string, Tone> = {
  DELIVERED: 'success',
  ACTIVE: 'success',
  CONFIRMED: 'success',
  OUT: 'brand',
  PAUSED: 'warning',
  PENDING: 'warning',
  FAILED: 'danger',
  MISSED: 'danger',
};

export function toneOf(status: string): Tone {
  return TONES[status] ?? 'neutral';
}
