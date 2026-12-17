export type ReviewerLogin = {
    phone: string;
    code: string;
};
/** A review sign-in is off unless both the phone and a 6-digit code are set. */
export declare function reviewerLogin(phone: string | undefined, code: string | undefined, label: string): ReviewerLogin | null;
export declare function reviewerMatches(login: ReviewerLogin | null, phone: string, code: string): boolean;
//# sourceMappingURL=reviewer.d.ts.map