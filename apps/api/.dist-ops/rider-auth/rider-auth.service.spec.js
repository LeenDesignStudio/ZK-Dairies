import { beforeEach, describe, expect, it } from 'vitest';
import { FakeSmsProvider } from '../providers/fake.js';
import { hashOtp } from '../customer-auth/otp.js';
import { RiderAuthService } from './rider-auth.service.js';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://zk:zk@localhost:5432/zk';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';
describe('rider sign-in', () => {
    const sessions = [];
    let approved = false;
    beforeEach(() => {
        sessions.length = 0;
        approved = false;
    });
    function service() {
        const challenge = {
            id: 'otp_1',
            phone: '+923001110001',
            codeHash: hashOtp(process.env.JWT_REFRESH_SECRET ?? '', '+923001110001', '123456'),
            expiresAt: new Date(Date.now() + 60_000),
            attempts: 0,
            consumedAt: null,
        };
        const prisma = {
            rider: { findUnique: async () => ({ id: 'rid_1', name: 'Ali', phone: '+923001110001', active: true }) },
            otpChallenge: {
                findFirst: async () => challenge,
                update: async () => challenge,
                updateMany: async () => ({ count: 0 }),
                create: async () => challenge,
                count: async () => 0,
            },
            riderDevice: {
                upsert: async (input) => {
                    if (input.update?.approved === true) {
                        approved = true;
                    }
                    return { id: 'dev_1', approved };
                },
                findUnique: async () => ({ id: 'dev_1', approved }),
                update: async () => {
                    approved = true;
                    return { id: 'dev_1', approved: true };
                },
            },
            riderSession: {
                create: async (input) => {
                    sessions.push({ riderId: input.data.riderId });
                    return input.data;
                },
            },
        };
        return new RiderAuthService(prisma, new FakeSmsProvider(), () => new Date(), () => '123456');
    }
    it('holds a new device until dispatch approves it, then signs the rider in', async () => {
        const auth = service();
        await expect(auth.verify('03001110001', '123456', 'device-1234')).resolves.toEqual({ status: 'PENDING' });
        expect(sessions).toHaveLength(0);
        await expect(auth.approve('dev_1')).resolves.toEqual({ id: 'dev_1', approved: true });
        const session = await auth.verify('03001110001', '123456', 'device-1234');
        expect(session.status).toBe('ACTIVE');
        expect(sessions).toHaveLength(1);
    });
    it('approves the review device and signs that rider in', async () => {
        process.env.REVIEWER_RIDER_PHONE = '03001110001';
        process.env.REVIEWER_RIDER_CODE = '246810';
        try {
            const auth = service();
            const session = await auth.verify('03001110001', '246810', 'review-device');
            expect(session.status).toBe('ACTIVE');
            expect(sessions).toHaveLength(1);
        }
        finally {
            delete process.env.REVIEWER_RIDER_PHONE;
            delete process.env.REVIEWER_RIDER_CODE;
        }
    });
});
