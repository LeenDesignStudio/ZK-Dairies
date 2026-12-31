import { describe, expect, it, vi } from 'vitest';
import { GatewayEmailProvider, GatewayPushProvider, GatewaySmsProvider, fillSmsTemplate, isExpoPushToken } from './real.js';

const reply = (status: number, body: string) => new Response(body, { status });

describe('SMS gateway', () => {
  it('fills the phone and message into a GET address, encoded', async () => {
    const fetchImpl = vi.fn(async () => reply(200, 'OK 123'));
    const sms = new GatewaySmsProvider({ url: 'https://sms.example/send?to={to}&text={message}', success: 'OK' }, fetchImpl);
    await expect(sms.send({ to: '+92 300 1234567', body: 'Code 12&34' })).resolves.toEqual({ id: 'OK 123' });
    expect(fetchImpl).toHaveBeenCalledWith('https://sms.example/send?to=923001234567&text=Code%2012%2634', { method: 'GET' });
  });

  it('posts a JSON body with escaped text', async () => {
    const fetchImpl = vi.fn(async () => reply(200, '{"ok":true}'));
    const sms = new GatewaySmsProvider({ url: 'https://sms.example/api', method: 'POST', body: '{"to":"{to_plus}","text":"{message}"}' }, fetchImpl);
    await sms.send({ to: '+923001234567', body: 'He said "hi"' });
    expect(fetchImpl).toHaveBeenCalledWith('https://sms.example/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"to":"+923001234567","text":"He said \\"hi\\""}',
    });
  });

  it('fails when the gateway reply lacks the success text or is an error', async () => {
    await expect(new GatewaySmsProvider({ url: 'https://x/{to}', success: 'OK' }, async () => reply(200, 'ERROR balance')).send({ to: '1', body: 'b' })).rejects.toThrow('refused');
    await expect(new GatewaySmsProvider({ url: 'https://x/{to}' }, async () => reply(500, '')).send({ to: '1', body: 'b' })).rejects.toThrow('refused');
    await expect(new GatewaySmsProvider({}).send({ to: '1', body: 'b' })).rejects.toThrow('not configured');
  });

  it('encodes only what the template mode needs', () => {
    expect(fillSmsTemplate('{to}|{message}', { to: '+92 300', body: 'a b' }, 'raw')).toBe('92300|a b');
  });
});

describe('email gateway', () => {
  it('sends a plain text email from the configured address', async () => {
    const sendMail = vi.fn(async () => ({ messageId: '<m1>' }));
    const email = new GatewayEmailProvider({ from: 'ZK <no-reply@zk.test>' }, { sendMail });
    await expect(email.send({ to: 'a@zk.test', subject: 'Reset', body: 'Link' })).resolves.toEqual({ id: '<m1>' });
    expect(sendMail).toHaveBeenCalledWith({ from: 'ZK <no-reply@zk.test>', to: 'a@zk.test', subject: 'Reset', text: 'Link' });
  });

  it('is not configured without a sender address', async () => {
    await expect(new GatewayEmailProvider({ url: 'smtp://x' }).send({ to: 'a', subject: 's', body: 'b' })).rejects.toThrow('not configured');
  });
});

describe('push gateway', () => {
  it('sends to Expo with the access token and returns the ticket id', async () => {
    const fetchImpl = vi.fn(async () => reply(200, JSON.stringify({ data: { status: 'ok', id: 'tkt_1' } })));
    const push = new GatewayPushProvider('expo-token', fetchImpl);
    await expect(push.send({ token: 'ExponentPushToken[abc]', title: 'Low balance', body: 'Top up' })).resolves.toEqual({ id: 'tkt_1' });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer expo-token');
    expect(JSON.parse(String(init.body))).toMatchObject({ to: 'ExponentPushToken[abc]', title: 'Low balance' });
  });

  it('reports a refused ticket and rejects tokens that are not Expo tokens', async () => {
    const push = new GatewayPushProvider(undefined, async () => reply(200, JSON.stringify({ data: { status: 'error', message: 'DeviceNotRegistered' } })));
    await expect(push.send({ token: 'ExpoPushToken[x]', title: 't', body: 'b' })).rejects.toThrow('DeviceNotRegistered');
    await expect(push.send({ token: 'device', title: 't', body: 'b' })).rejects.toThrow('not an Expo push token');
    expect(isExpoPushToken('ExponentPushToken[a1]')).toBe(true);
  });
});
