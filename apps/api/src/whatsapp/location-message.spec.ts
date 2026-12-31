import { describe, expect, it } from 'vitest';
import { parseWebhook } from './parse-webhook.js';

function payload(location: Record<string, unknown>) {
  return { entry: [{ changes: [{ value: { messages: [{ from: '923001110001', id: 'wamid.1', timestamp: '1767225600', type: 'location', location }] } }] }] };
}

describe('a shared WhatsApp pin', () => {
  it('keeps the point, name and address in the chat text and still hands the point to sign-up', () => {
    const [message] = parseWebhook(payload({ latitude: 31.5061234, longitude: 74.3371234, name: 'Grand Square Mall', address: 'Main Boulevard Gulberg, Lahore' })).messages;
    expect(message?.body).toBe('[location] 31.506123,74.337123 Grand Square Mall, Main Boulevard Gulberg, Lahore');
    expect(message?.location).toEqual({ lat: '31.506123', lng: '74.337123' });
  });

  it('keeps a bare dropped pin without a name', () => {
    const [message] = parseWebhook(payload({ latitude: 31.47, longitude: 74.41 })).messages;
    expect(message?.body).toBe('[location] 31.470000,74.410000');
  });
});
