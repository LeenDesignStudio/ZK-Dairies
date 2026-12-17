export async function initSentry(dsn) {
    if (dsn === undefined || dsn.length === 0) {
        return;
    }
    const sentry = await import('@sentry/node');
    sentry.init({ dsn, tracesSampleRate: 0 });
}
//# sourceMappingURL=sentry.js.map