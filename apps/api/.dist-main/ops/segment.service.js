var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { z } from 'zod';
import { readRules, segmentFilter, segmentRulesSchema } from '../notify/segments.js';
import { parseBody } from '../parse.js';
const segmentSchema = z.object({ name: z.string().trim().min(1).max(80), rules: segmentRulesSchema });
let SegmentService = class SegmentService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list() {
        const rows = await this.prisma.segment.findMany({ orderBy: { updatedAt: 'desc' } });
        return Promise.all(rows.map(async (row) => ({
            id: row.id,
            name: row.name,
            rules: readRules(row.rule),
            customers: await this.size(row.rule),
            updatedAt: row.updatedAt.toISOString(),
        })));
    }
    /** How many customers match lines that are still being written. */
    async count(rules) {
        let lines;
        try {
            lines = JSON.parse(rules ?? '');
        }
        catch {
            throw new BadRequestException('Choose who is in this segment');
        }
        return { customers: await this.size({ rules: parseBody(segmentRulesSchema, lines) }) };
    }
    add(body) {
        const input = parseBody(segmentSchema, body);
        return this.saving(() => this.prisma.segment.create({ data: { name: input.name, rule: { rules: input.rules } }, select: { id: true } }));
    }
    edit(id, body) {
        const input = parseBody(segmentSchema, body);
        return this.saving(() => this.prisma.segment.update({ where: { id }, data: { name: input.name, rule: { rules: input.rules } }, select: { id: true } }));
    }
    async remove(id) {
        if ((await this.prisma.campaign.count({ where: { segmentId: id } })) > 0) {
            throw new ConflictException('A campaign uses this segment');
        }
        return this.saving(() => this.prisma.segment.delete({ where: { id }, select: { id: true } }));
    }
    async size(rule) {
        return this.prisma.customer.count({ where: await segmentFilter(this.prisma, rule) });
    }
    async saving(write) {
        try {
            return await write();
        }
        catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ConflictException('That segment name is already used');
            }
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('Not found');
            }
            throw error;
        }
    }
};
SegmentService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], SegmentService);
export { SegmentService };
//# sourceMappingURL=segment.service.js.map