import type { WhatsAppOutbound } from '../providers/types.js';
import { type Action } from './intent.js';
import { type ChatKey, type Voice } from './voice.js';
export type Choice = {
    action: Action;
    key: ChatKey;
    values?: Record<string, string>;
};
/** Writes messages to one person in their voice, about one plan. */
export declare class Talk {
    readonly to: string;
    readonly voice: Voice;
    readonly planId: string | null;
    constructor(to: string, voice: Voice, planId?: string | null);
    about(planId: string): Talk;
    say(key: ChatKey, values?: Record<string, string>): string;
    text(key: ChatKey, values?: Record<string, string>): WhatsAppOutbound;
    ask(body: string, choices: readonly Choice[]): WhatsAppOutbound;
    list(body: string, button: ChatKey, section: ChatKey, rows: readonly {
        action: Action;
        planId?: string;
        title: string;
        description?: string;
    }[]): WhatsAppOutbound;
    /** "Anything else?" with the menu button. */
    more(): WhatsAppOutbound;
}
//# sourceMappingURL=talk.d.ts.map