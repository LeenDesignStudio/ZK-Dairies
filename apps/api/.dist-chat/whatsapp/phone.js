export function normalizePhone(input) {
    const digits = input.replace(/\D/g, '');
    return `+${digits}`;
}
export function hubField(query, name) {
    const flat = query[`hub.${name}`];
    if (typeof flat === 'string') {
        return flat;
    }
    const hub = query.hub;
    if (typeof hub === 'object' && hub !== null && name in hub) {
        const value = hub[name];
        if (typeof value === 'string') {
            return value;
        }
    }
    return '';
}
//# sourceMappingURL=phone.js.map