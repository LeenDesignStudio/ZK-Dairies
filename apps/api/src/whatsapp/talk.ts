import type { WhatsAppOutbound } from '../providers/types.js';
import { encode, type Action } from './intent.js';
import { say, type ChatKey, type Voice } from './voice.js';

const BUTTON_LIMIT = 20;
const ROW_LIMIT = 24;

export type Choice = { action: Action; key: ChatKey; values?: Record<string, string> };

function clip(text: string, limit: number): string {
  return [...text].length > limit ? `${[...text].slice(0, limit - 1).join('')}…` : text;
}

/** Writes messages to one person in their voice, about one plan. */
export class Talk {
  constructor(
    readonly to: string,
    readonly voice: Voice,
    readonly planId: string | null = null,
  ) {}

  about(planId: string): Talk {
    return new Talk(this.to, this.voice, planId);
  }

  say(key: ChatKey, values?: Record<string, string>): string {
    return say(this.voice, key, values);
  }

  text(key: ChatKey, values?: Record<string, string>): WhatsAppOutbound {
    return { kind: 'text', to: this.to, body: this.say(key, values) };
  }

  ask(body: string, choices: readonly Choice[]): WhatsAppOutbound {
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

  list(body: string, button: ChatKey, section: ChatKey, rows: readonly { action: Action; planId?: string; title: string; description?: string }[]): WhatsAppOutbound {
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
  more(): WhatsAppOutbound {
    return new Talk(this.to, this.voice).ask(this.say('more'), [{ action: { name: 'menu', args: [] }, key: 'button.menu' }]);
  }
}
