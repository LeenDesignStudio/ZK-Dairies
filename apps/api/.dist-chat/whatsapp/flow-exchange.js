import { earliestStartDate } from './cutoff.js';
import { answersFrom, notifyOutcome, phoneFromToken } from './journey.js';
import { unitLabel } from './plan-change.js';
import { completeRegistration } from './register.js';
import { say } from './voice.js';
function record(value) {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return value;
    }
    return null;
}
function text(data, key) {
    const value = data[key];
    return typeof value === 'string' ? value.trim() : '';
}
async function planScreen(deps, carried, error) {
    const products = await deps.store.products();
    const starts = [
        earliestStartDate(deps.now, await deps.store.cutoff('MORNING')),
        earliestStartDate(deps.now, await deps.store.cutoff('EVENING')),
    ].sort();
    return {
        screen: 'PLAN',
        data: {
            ...carried,
            products: products.filter((item) => item.active).map((item) => ({ id: item.id, title: `${item.name} ${unitLabel(item.unit)}` })),
            min_date: starts[0] ?? '',
            error_message: error,
        },
    };
}
/** Two screens: the address, then the plan. */
export async function answerFlow(payload, deps) {
    const request = record(payload);
    const action = request && typeof request.action === 'string' ? request.action : '';
    if (action === 'ping') {
        return { data: { status: 'active' } };
    }
    const data = record(request?.data) ?? {};
    const screen = typeof request?.screen === 'string' ? request.screen : '';
    const token = typeof request?.flow_token === 'string' ? request.flow_token : '';
    if (action === 'INIT' || action === 'BACK' || action.length === 0 || (screen !== 'DETAILS' && screen !== 'PLAN')) {
        return { screen: 'DETAILS', data: {} };
    }
    const carried = {
        name: text(data, 'name'),
        address: text(data, 'address'),
        area: text(data, 'area'),
        landmark: text(data, 'landmark'),
        instructions: text(data, 'instructions'),
    };
    if (screen === 'DETAILS') {
        return planScreen(deps, carried, '');
    }
    const phone = phoneFromToken(token);
    const voice = phone && (await deps.store.language(phone)) === 'UR' ? 'ur' : 'en';
    const answers = phone ? answersFrom(data, phone, token) : null;
    if (!phone || !answers) {
        return planScreen(deps, carried, say(voice, 'register.details'));
    }
    const outcome = await completeRegistration(answers, deps);
    if (outcome.outcome === 'invalid') {
        return planScreen(deps, carried, outcome.message);
    }
    try {
        await notifyOutcome(outcome, phone, voice, deps.send, 'flow');
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Registration reply failed: ${message}`);
    }
    return {
        screen: 'SUCCESS',
        data: { extension_message_response: { params: { flow_token: token } } },
    };
}
//# sourceMappingURL=flow-exchange.js.map