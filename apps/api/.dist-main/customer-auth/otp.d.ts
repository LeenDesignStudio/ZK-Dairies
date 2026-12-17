export declare const OTP_DIGITS = 6;
export declare const OTP_TTL_MS: number;
export declare const OTP_MAX_ATTEMPTS = 5;
export declare const OTP_RESEND_MS: number;
export declare const OTP_SEND_LIMIT = 5;
export declare const OTP_SEND_WINDOW_MS: number;
/** Wrong codes lock the number for this long, even if a new code is asked for. */
export declare const OTP_LOCK_MS: number;
export declare function customerPhone(input: string): string | null;
export declare function sixDigitCode(draw: (max: number) => number): string;
export declare function hashOtp(secret: string, phone: string, code: string): string;
export declare function otpMatches(secret: string, phone: string, code: string, hash: string): boolean;
export declare function withinWindow(times: number[], now: number, windowMs: number): number[];
export declare function otpLocked(latest: {
    attempts: number;
    createdAt: Date;
} | null, now: number): boolean;
export declare function decideSend(input: {
    lastSentAt: number | null;
    phoneSends: number;
    ipSends: number;
    now: number;
}): {
    ok: true;
} | {
    ok: false;
    reason: 'cooldown' | 'phone' | 'ip';
};
export declare function decideVerify(input: {
    exists: boolean;
    expired: boolean;
    attempts: number;
    matches: boolean;
}): {
    ok: true;
} | {
    ok: false;
    reason: 'missing' | 'expired' | 'locked' | 'mismatch';
};
//# sourceMappingURL=otp.d.ts.map