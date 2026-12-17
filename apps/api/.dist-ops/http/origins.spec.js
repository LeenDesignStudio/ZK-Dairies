import { describe, expect, it } from 'vitest';
import { parseOrigins } from './origins.js';
describe('CORS origins', () => {
    it('accepts a comma-separated allow-list', () => {
        expect(parseOrigins(' https://staging.example , http://localhost:3000 ')).toEqual([
            'https://staging.example',
            'http://localhost:3000',
        ]);
    });
    it('rejects an empty list and a non-http origin', () => {
        expect(() => parseOrigins('  ')).toThrow(/at least one origin/);
        expect(() => parseOrigins('javascript:alert(1)')).toThrow(/http/);
    });
});
