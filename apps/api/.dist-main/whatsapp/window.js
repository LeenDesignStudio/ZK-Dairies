export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
export function serviceWindowOpen(lastInboundAt, now) {
    if (!lastInboundAt) {
        return false;
    }
    return now.getTime() - lastInboundAt.getTime() < SERVICE_WINDOW_MS;
}
export function templateLanguage(code) {
    const lower = code.toLowerCase();
    if (lower === 'en' || lower.startsWith('en_')) {
        return 'EN';
    }
    if (lower === 'ur' || lower.startsWith('ur_')) {
        return 'UR';
    }
    return null;
}
//# sourceMappingURL=window.js.map