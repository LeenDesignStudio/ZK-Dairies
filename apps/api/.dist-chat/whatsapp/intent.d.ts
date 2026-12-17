import { type Voice } from './voice.js';
/**
 * What the customer wants, as a name and plain arguments. The same text goes into button ids, so a
 * tapped button carries everything needed to finish the change.
 */
export declare const ACTIONS: readonly ["menu", "yes", "no", "date", "pause", "pause-pick", "pause-ask", "pause-set", "resume", "resume-pick", "resume-ask", "resume-set", "qty", "qty-ask", "qty-day", "qty-every", "qty-limit", "slot", "slot-ask", "slot-set", "skip", "skip-ask", "skip-set", "missed", "missed-ask", "missed-pick", "missed-set", "invoice", "invoice-send", "statement", "pay", "proof", "proof-no", "stop", "cancel", "cancel-set", "support", "quality", "register", "prices", "areas"];
export type ActionName = (typeof ACTIONS)[number];
export type Action = {
    name: ActionName;
    args: string[];
};
export type Tapped = {
    action: Action;
    planId: string | null;
    roman: boolean;
};
export declare const MAX_QTY = 10;
export declare function act(name: ActionName, ...args: (string | number)[]): Action;
export declare function encode(action: Action, planId: string | null, voice: Voice): string;
export declare function decode(replyId: string): Tapped | null;
export type Prompt = 'pause-pick' | 'resume-pick' | 'missed-pick' | null;
/** Which open question the last message asked, if it asked for typed text. */
export declare function promptOf(lastOutbound: string | null): Prompt;
export type Reading = {
    today: string;
    prompt: Prompt;
    unitMl: number | null;
};
/** Read typed text. Anything that would change a delivery comes back as a question, never as the change. */
export declare function readText(body: string, reading: Reading): Action;
/** Money or billing words in a photo caption. */
export declare function looksLikePayment(caption: string): boolean;
export declare function looksLikeProblem(caption: string): boolean;
//# sourceMappingURL=intent.d.ts.map