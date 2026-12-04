export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function serviceWindowOpen(lastInboundAt: Date | null, now: Date): boolean {
  if (!lastInboundAt) {
    return false;
  }
  return now.getTime() - lastInboundAt.getTime() < SERVICE_WINDOW_MS;
}

export function templateLanguage(code: string): 'EN' | 'UR' | null {
  const lower = code.toLowerCase();
  if (lower === 'en' || lower.startsWith('en_')) {
    return 'EN';
  }
  if (lower === 'ur' || lower.startsWith('ur_')) {
    return 'UR';
  }
  return null;
}
