import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { securityHeaders } from './helmet.js';

describe('helmet headers', () => {
  it('sets nosniff and leaves cross-origin reads to the CORS allow-list', async () => {
    const headers = securityHeaders() as (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
    const server = createServer((req, res) => {
      headers(req, res, () => {
        res.statusCode = 200;
        res.end('ok');
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
      expect(response.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});