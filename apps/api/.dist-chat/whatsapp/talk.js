import { encode } from './intent.js';
import { say } from './voice.js';
const BUTTON_LIMIT = 20;
const ROW_LIMIT = 24;
function clip(text, limit) {
    return [...text].length > limit ? `${[...text].slice(0, limit - 1).join('')}…` : text;
}
/** Writes messages to one person in their voice, about one plan. */
export class Talk {
    to;
    voice;
    planId;
    constructor(to, voice, planId = null) {
        this.to = to;
        this.voice = voice;
        this.planId = planId;
    }
    about(planId) {
        return new Talk(this.to, this.voice, planId);
    }
    say(key, values) {
        return say(this.voice, key, values);
    }
    text(key, values) {
        return { kind: 'text', to: this.to, body: this.say(key, values) };
    }
    ask(body, choices) {
        return {
            kind: 'buttons',
            to: this.to,
            body,
            buttons: choices.map((choice) => ({
                id: encode(choice.action, this.planId, this.voice),
                title: clip(this.say(choice.key, choice.values), BUTTON_LIMIT),
            })),
        };
    }
    list(body, button, section, rows) {
        return {
            kind: 'list',
            to: this.to,
            body,
            button: clip(this.say(button), BUTTON_LIMIT),
            sections: [
                {
                    title: clip(this.say(section), ROW_LIMIT),
                    rows: rows.slice(0, 10).map((row) => ({
                        id: encode(row.action, row.planId ?? this.planId, this.voice),
                        title: clip(row.title, ROW_LIMIT),
                        ...(row.description ? { description: clip(row.description, 72) } : {}),
                    })),
                },
            ],
        };
    }
    /** "Anything else?" with the menu button. */
    more() {
        return new Talk(this.to, this.voice).ask(this.say('more'), [{ action: { name: 'menu', args: [] }, key: 'button.menu' }]);
    }
}
//# sourceMappingURL=talk.js.map