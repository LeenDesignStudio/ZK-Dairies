import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { apiMarkdown, openApiDocument, routesFromSource, routesFromSources } from './openapi.js';
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const docsRoot = join(srcRoot, '../../../docs');
function controllerSources() {
    const files = [];
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const full = join(dir, name);
            if (statSync(full).isDirectory()) {
                walk(full);
            }
            else if (name.endsWith('.controller.ts')) {
                files.push(readFileSync(full, 'utf8'));
            }
        }
    };
    walk(srcRoot);
    return files;
}
describe('openapi', () => {
    it('reads a controller path, permission, and open gate', () => {
        const routes = routesFromSource(`
      @Controller('health')
      export class HealthController {
        @Public()
        @Get()
        check() {}

        @Post('reload')
        @RequirePermission('users.write')
        reload() {}

        @RequirePermission('support.read')
        @Patch('note')
        note() {}
      }
    `);
        expect(routes).toEqual([
            { method: 'get', path: '/health', access: 'open', permission: null },
            { method: 'post', path: '/health/reload', access: 'staff', permission: 'users.write' },
            { method: 'patch', path: '/health/note', access: 'staff', permission: 'support.read' },
        ]);
    });
    it('lists the live routes and matches the generated API document', () => {
        const routes = routesFromSources(controllerSources());
        expect(routes).toContainEqual({ method: 'get', path: '/health', access: 'open', permission: null });
        expect(routes).toContainEqual({ method: 'post', path: '/auth/login', access: 'open', permission: null });
        expect(routes).toContainEqual({ method: 'get', path: '/handover/export', access: 'staff', permission: 'users.write' });
        const document = openApiDocument(routes);
        const markdown = apiMarkdown(document);
        expect(markdown).toContain('| GET | /health | Open gate |');
        expect(markdown).toContain('| GET | /handover/export | Staff sign-in, users.write |');
        expect(markdown).not.toContain('passwordHash');
        expect(JSON.stringify(document)).not.toContain('passwordHash');
        if (process.env.WRITE_API_DOCS === '1') {
            writeFileSync(join(docsRoot, 'openapi.json'), `${JSON.stringify(document, null, 2)}\n`);
            writeFileSync(join(docsRoot, 'API.md'), markdown);
        }
        expect(readFileSync(join(docsRoot, 'API.md'), 'utf8')).toBe(markdown);
        expect(readFileSync(join(docsRoot, 'openapi.json'), 'utf8')).toBe(`${JSON.stringify(document, null, 2)}\n`);
    });
});
