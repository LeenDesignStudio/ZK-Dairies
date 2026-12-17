/** {{1}}, {{2}} in order with no gaps, as WhatsApp requires. Null when the numbering is wrong. */
export function placeholderCount(body) {
    const numbers = [...new Set([...body.matchAll(/\{\{(\d+)\}\}/g)].map((match) => Number(match[1])))].sort((a, b) => a - b);
    return numbers.every((number, index) => number === index + 1) ? numbers.length : null;
}
/** Only an approved template may be sent, and any change to its words goes back to review. */
export function nextStatus(input) {
    if (input.wanted !== undefined && input.wanted !== input.current) {
        return input.wanted;
    }
    return input.contentChanged ? 'PENDING' : input.current;
}
//# sourceMappingURL=template-rules.js.map