import { UnauthorizedException } from '@nestjs/common';
export function actor(request) {
    if (!request.user) {
        throw new UnauthorizedException('Sign in required');
    }
    return request.user.id;
}
//# sourceMappingURL=actor.js.map