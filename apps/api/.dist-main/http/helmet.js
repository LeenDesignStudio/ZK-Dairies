import helmet from 'helmet';
export function securityHeaders() {
    return helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    });
}
//# sourceMappingURL=helmet.js.map