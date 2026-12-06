export async function initSentry(dsn: string | undefined): Promise<void> {
  if (dsn === undefined || dsn.length === 0) {
    return;
  }
  const sentry = await import('@sentry/node');
  sentry.init({ dsn, tracesSampleRate: 0 });
}
