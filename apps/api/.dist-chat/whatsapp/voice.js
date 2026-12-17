import { t } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
const ROMAN = /(?<![\p{L}])(?:nahi|nahin|nai|chahiye|chahye|chahiay|doodh|dudh|kal|aaj|bhai|mein|karo|karna|krdo|dein|haan|han|jee|mujhe|tareekh|tarikh|band|ruk|roko|chalu|shuru|subah|sham|shaam|mera|meri|kitna|hisab|parson|aya|aaya|bhejo|bhej|theek|shukriya)(?![\p{L}])/iu;
export function voiceOf(body, language) {
    if (/[\u0600-\u06ff]/.test(body)) {
        return 'ur';
    }
    if (ROMAN.test(body)) {
        return 'roman';
    }
    return language === 'UR' ? 'ur' : 'en';
}
export function say(voice, key, values = {}) {
    const text = voice === 'roman' ? t('en', `chat.roman.${key}`) : t(voice, `chat.${key}`);
    return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}
/** Whole rupees in a chat, unless there is a fraction to show. */
export function rupees(paisa, voice) {
    return formatPaisa(paisa, voice === 'ur' ? 'ur' : 'en').replace(/\.00$/, '');
}
export function invoiceRef(number) {
    return `INV-${String(number).padStart(4, '0')}`;
}
export function ticketRef(number) {
    return `T-${String(number).padStart(4, '0')}`;
}
export function receiptRef(number) {
    return `RC-${String(number).padStart(4, '0')}`;
}
//# sourceMappingURL=voice.js.map