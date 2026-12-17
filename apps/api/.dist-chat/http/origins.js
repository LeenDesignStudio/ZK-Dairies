export function parseOrigins(value) {
    const origins = value
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    if (origins.length === 0) {
        throw new Error('ADMIN_ORIGIN needs at least one origin');
    }
    for (const origin of origins) {
        let url;
        try {
            url = new URL(origin);
        }
        catch {
            throw new Error('ADMIN_ORIGIN must be http(s) URLs');
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            throw new Error('ADMIN_ORIGIN must be http(s) URLs');
        }
    }
    return origins;
}
//# sourceMappingURL=origins.js.map