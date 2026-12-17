export const QUIET_START = '21:00';
export const QUIET_END = '08:00';
export const SEND_BATCH = 100;
/** The rows on the customer's notification settings screen. */
export const TOPICS = ['DELIVERY', 'WALLET', 'LOW_BALANCE', 'BILLS', 'OFFERS'];
export function karachiMinutes(now) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Karachi',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === 'hour')?.value);
    const minute = Number(parts.find((part) => part.type === 'minute')?.value);
    if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) {
        return 0;
    }
    return hour * 60 + minute;
}
export function parseClock(value) {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) {
        return null;
    }
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) {
        return null;
    }
    return hour * 60 + minute;
}
/** Quiet from `start` inclusive until `end` exclusive. An overnight window crosses midnight. */
export function inQuietHours(now, start, end) {
    const from = parseClock(start);
    const to = parseClock(end);
    if (from === null || to === null || from === to) {
        return false;
    }
    const minutes = karachiMinutes(now);
    if (from < to) {
        return minutes >= from && minutes < to;
    }
    return minutes >= from || minutes < to;
}
const TOPIC_OF = {
    ORDER: 'DELIVERY',
    DELIVERY: 'DELIVERY',
    WALLET: 'WALLET',
    PAYMENT: 'WALLET',
    LOW_BALANCE: 'LOW_BALANCE',
    REMINDER: 'BILLS',
    DELAY: 'DELIVERY',
    CAMPAIGN: 'OFFERS',
};
/** Read stored switches. Anything that is not an explicit off stays on. */
export function readTopics(value) {
    if (typeof value !== 'object' || value === null) {
        return {};
    }
    const source = value;
    const result = {};
    for (const topic of TOPICS) {
        const row = source[topic];
        if (typeof row !== 'object' || row === null) {
            continue;
        }
        const flags = row;
        result[topic] = { push: flags.push !== false, sms: flags.sms !== false, whatsapp: flags.whatsapp !== false };
    }
    return result;
}
/** Narrow the overall channel switches to one event. */
export function prefFor(pref, topics, event) {
    const row = readTopics(topics)[TOPIC_OF[event]];
    return {
        ...pref,
        push: pref.push && row?.push !== false,
        sms: pref.sms && row?.sms !== false,
        whatsapp: pref.whatsapp && row?.whatsapp !== false,
    };
}
/** Keep only the channels a campaign was set up for. An empty list allows all of them. */
export function limitTo(pref, channels) {
    if (channels.length === 0) {
        return pref;
    }
    return {
        ...pref,
        push: pref.push && channels.includes('PUSH'),
        sms: pref.sms && channels.includes('SMS'),
        whatsapp: pref.whatsapp && channels.includes('WHATSAPP'),
    };
}
/** Fill a template's slots. The first name goes in a name slot and the message goes in the others. */
export function templateValues(variables, name, body) {
    if (!Array.isArray(variables)) {
        return [body];
    }
    return variables.map((slot) => (typeof slot === 'string' && slot.toLowerCase().includes('name') ? name : body));
}
/** One channel: push when a device is registered, otherwise SMS, otherwise an opted-in WhatsApp template. */
export function pickChannel(pref) {
    if (pref.push && pref.hasPushToken) {
        return 'PUSH';
    }
    if (pref.sms) {
        return 'SMS';
    }
    if (pref.whatsapp && pref.whatsappOptIn) {
        return 'WHATSAPP';
    }
    return null;
}
export function templateName(event) {
    switch (event) {
        case 'ORDER':
            return 'order_update';
        case 'DELIVERY':
        case 'DELAY':
            return 'delivery_update';
        case 'WALLET':
            return 'wallet_alert';
        case 'PAYMENT':
            return 'payment_alert';
        case 'LOW_BALANCE':
            return 'wallet_low_balance';
        case 'REMINDER':
            return 'reminder';
        case 'CAMPAIGN':
            return 'campaign_message';
    }
}
export function parseSendAt(value) {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
        return null;
    }
    const zoned = /[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed) ? trimmed : `${trimmed}:00+05:00`;
    const parsed = new Date(zoned);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}
export function segmentWhere(rule) {
    if (typeof rule !== 'object' || rule === null) {
        return { id: { in: [] } };
    }
    const row = rule;
    const where = {};
    if (row.status === 'INACTIVE') {
        where.status = 'INACTIVE';
    }
    else if (row.status === 'ACTIVE') {
        where.status = 'ACTIVE';
        where.subscriptions = { some: { status: 'ACTIVE' } };
    }
    else if (row.status === 'PAUSED') {
        where.subscriptions = { some: { status: 'PAUSED' } };
    }
    if (row.language === 'EN' || row.language === 'UR') {
        where.language = row.language;
    }
    if (Object.keys(where).length === 0) {
        return { id: { in: [] } };
    }
    return where;
}
export function winBackWhere() {
    return { OR: [{ status: 'INACTIVE' }, { subscriptions: { some: { status: 'PAUSED' } } }] };
}
export function referralWhere() {
    return { status: 'ACTIVE', subscriptions: { some: { status: 'ACTIVE' } } };
}
//# sourceMappingURL=rules.js.map