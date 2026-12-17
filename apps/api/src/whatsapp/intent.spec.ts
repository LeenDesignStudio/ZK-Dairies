import { describe, expect, it } from 'vitest';
import { periodLabel, readDates } from './dates.js';
import { act, decode, encode, promptOf, readText } from './intent.js';
import { say } from './voice.js';

/** Saturday. */
const today = '2026-12-05';

function read(body: string): string {
  const { name, args } = readText(body, { today, prompt: null, unitMl: 1000 });
  return [name, ...args].join(' ');
}

describe('reading free text', () => {
  it.each([
    ['bhai 10 tareekh ko 3 packet chahiye', 'qty-ask 3 2026-12-10'],
    ['3 litres daily', 'qty-ask 3'],
    ['kal 2 packet extra', 'qty'],
    ['1.5 litre chahiye', 'qty'],
    ['12 packets', 'qty-limit'],
    ['evening mein bhej dein please', 'slot-ask EVENING'],
    ['good morning', 'menu'],
    ['aaj doodh nahi aya abhi tak', 'missed-ask 2026-12-05'],
    ['kal doodh nahi aya', 'missed-ask 2026-12-04'],
    ['kal doodh nahi chahiye', 'skip-ask 2026-12-06'],
    ['parson nahi chahiye', 'skip-ask 2026-12-07'],
    ['band', 'pause'],
    ['pause 6 se 9 dec', 'pause-ask 2026-12-06 2026-12-09'],
    ['stop my milk', 'stop'],
    ['cancel', 'stop'],
    ['dobara shuru karein monday', 'resume-ask 2026-12-07'],
    ['the milk was sour', 'quality'],
    ['bill kitna hai', 'invoice'],
    ['10 Dec', 'date 2026-12-10'],
    ['change my quantity', 'qty'],
    ['I want to change the slot', 'slot'],
    ['prices', 'prices'],
    ['which areas do you cover', 'areas'],
    ['mujhe register karna hai', 'register'],
    ['haan', 'yes'],
    ['nahi', 'no'],
    ['کل دودھ نہیں چاہیے', 'skip-ask 2026-12-06'],
    ['hello there', 'menu'],
  ])('%s', (body, expected) => {
    expect(read(body)).toBe(expected);
  });

  it('finds dates across a year end and rejects ones that do not exist', () => {
    expect(readDates('30 Dec to 2 Jan', today).dates).toEqual(['2026-12-30', '2027-01-02']);
    expect(readDates('31/2', today).dates).toEqual([]);
    expect(periodLabel('2026-11-29', '2026-12-05', 'en')).toBe('29 Nov–5 Dec');
  });
});

describe('an open question', () => {
  it('takes dates typed straight after it', () => {
    const asked = say('en', 'pause.askLate', { time: '9:49 pm', date: 'Sat 19 Dec' });
    const prompt = promptOf(asked);
    expect(prompt).toBe('pause-pick');
    expect(readText('24 Dec to 26 Dec', { today, prompt, unitMl: 1000 })).toEqual(act('pause-set', '2026-12-24', '2026-12-26'));
    expect(promptOf(say('roman', 'resume.askPlain'))).toBe('resume-pick');
    expect(promptOf(say('en', 'pause.alreadyPlain'))).toBeNull();
  });
});

describe('button ids', () => {
  it('carry the action, the plan and the voice', () => {
    const id = encode(act('pause-set', '2026-12-06', '2026-12-09'), 'sub_1', 'roman');
    expect(id).toBe('pause-set:2026-12-06:2026-12-09@sub_1~r');
    expect(decode(id)).toEqual({ action: act('pause-set', '2026-12-06', '2026-12-09'), planId: 'sub_1', roman: true });
    expect(decode('pause')).toEqual({ action: act('pause'), planId: null, roman: false });
  });

  it('refuses ids that are not whole', () => {
    expect(['qty-day:99:2026-12-06', 'pause-set:soon', 'drop', 'slot-set:NIGHT'].map(decode)).toEqual([null, null, null, null]);
  });
});
