import { describe, expect, it } from 'vitest';
import { initSentry } from './sentry.js';
describe('sentry', () => {
    it('does nothing when no DSN is configured', async () => {
        await expect(initSentry(undefined)).resolves.toBeUndefined();
    });
});
