/** A third confirmed top-up in the same hour is reviewed. The money still posts. */
export function topUpReview(confirmedInTheLastHour) {
    if (confirmedInTheLastHour >= 3) {
        return 'Too many top-ups in one hour';
    }
    return null;
}
/** A refund asked within a week of a promo is reviewed. The approval still stands. */
export function refundReview(promoInTheLastWeek) {
    if (promoInTheLastWeek) {
        return 'A refund was asked after a promo';
    }
    return null;
}
/** One device cannot collect the same promo for two customers. */
export function promoBlocked(sharedDeviceAlreadyRedeemed) {
    return sharedDeviceAlreadyRedeemed;
}
const BROWSERS = [
    [/Edg\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Firefox\//, 'Firefox'],
    [/Chrome\//, 'Chrome'],
    [/Safari\//, 'Safari'],
];
const SYSTEMS = [
    [/iPhone|iPad/, 'iOS'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS X/, 'macOS'],
    [/Linux/, 'Linux'],
];
/** "Chrome · Windows" from a browser's own description. */
export function deviceName(userAgent) {
    if (!userAgent) {
        return null;
    }
    const names = [BROWSERS, SYSTEMS].flatMap((list) => list.find(([pattern]) => pattern.test(userAgent))?.[1] ?? []);
    return names.length === 0 ? null : names.join(' · ');
}
//# sourceMappingURL=rules.js.map