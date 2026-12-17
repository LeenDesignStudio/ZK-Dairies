const SECRET_FIELDS = new Set([
    'passwordHash',
    'pinHash',
    'codeHash',
    'tokenHash',
    'rawCallback',
    'accessToken',
    'refreshToken',
]);
export function stripSecrets(value) {
    if (Array.isArray(value)) {
        return value.map((item) => stripSecrets(item));
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (value !== null && typeof value === 'object') {
        const out = {};
        for (const [key, item] of Object.entries(value)) {
            if (SECRET_FIELDS.has(key)) {
                continue;
            }
            out[key] = stripSecrets(item);
        }
        return out;
    }
    return value;
}
export function handoverFile(input) {
    const stripped = stripSecrets(input);
    if (stripped === null || typeof stripped !== 'object' || Array.isArray(stripped)) {
        throw new Error('Handover export was empty');
    }
    return { money: 'paisa', ...stripped };
}
//# sourceMappingURL=export.js.map