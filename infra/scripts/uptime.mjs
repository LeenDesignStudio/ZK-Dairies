import { pathToFileURL } from 'node:url';

export function healthOk(body) {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  if (!('status' in body) || body.status !== 'ok') {
    return false;
  }
  if (!('checks' in body) || typeof body.checks !== 'object' || body.checks === null) {
    return false;
  }
  return body.checks.db === 'ok' && body.checks.redis === 'ok';
}

export async function checkOnce(url, fetchImpl = fetch) {
  const response = await fetchImpl(url);
  const body = await response.json().catch(() => null);
  return response.ok && healthOk(body);
}

async function loop() {
  const url = process.env.HEALTH_URL;
  if (!url) {
    throw new Error('HEALTH_URL is required');
  }
  const once = process.argv.includes('--once');
  for (;;) {
    const ok = await checkOnce(url).catch(() => false);
    if (ok) {
      console.log(`health ok ${url}`);
    } else {
      console.error(`health check failed ${url}`);
      if (once) {
        process.exit(1);
      }
    }
    if (once) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 60_000));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loop().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
