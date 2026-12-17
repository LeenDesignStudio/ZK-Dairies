import { BadRequestException } from '@nestjs/common';
export function parseBody(schema, body) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
        const message = parsed.error.issues
            .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
            .join('\n');
        throw new BadRequestException(message);
    }
    return parsed.data;
}
//# sourceMappingURL=parse.js.map