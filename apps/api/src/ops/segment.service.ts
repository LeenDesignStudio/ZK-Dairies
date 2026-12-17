import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { z } from 'zod';
import { readRules, segmentFilter, segmentRulesSchema, type SegmentRule } from '../notify/segments.js';
import { parseBody } from '../parse.js';

const segmentSchema = z.object({ name: z.string().trim().min(1).max(80), rules: segmentRulesSchema });

export type SegmentRow = { id: string; name: string; rules: SegmentRule[]; customers: number; updatedAt: string };

@Injectable()
export class SegmentService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async list(): Promise<SegmentRow[]> {
    const rows = await this.prisma.segment.findMany({ orderBy: { updatedAt: 'desc' } });
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.name,
        rules: readRules(row.rule),
        customers: await this.size(row.rule),
        updatedAt: row.updatedAt.toISOString(),
      })),
    );
  }

  /** How many customers match lines that are still being written. */
  async count(rules: string | undefined): Promise<{ customers: number }> {
    let lines: unknown;
    try {
      lines = JSON.parse(rules ?? '');
    } catch {
      throw new BadRequestException('Choose who is in this segment');
    }
    return { customers: await this.size({ rules: parseBody(segmentRulesSchema, lines) }) };
  }

  add(body: unknown): Promise<{ id: string }> {
    const input = parseBody(segmentSchema, body);
    return this.saving(() => this.prisma.segment.create({ data: { name: input.name, rule: { rules: input.rules } }, select: { id: true } }));
  }

  edit(id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(segmentSchema, body);
    return this.saving(() =>
      this.prisma.segment.update({ where: { id }, data: { name: input.name, rule: { rules: input.rules } }, select: { id: true } }),
    );
  }

  async remove(id: string): Promise<{ id: string }> {
    if ((await this.prisma.campaign.count({ where: { segmentId: id } })) > 0) {
      throw new ConflictException('A campaign uses this segment');
    }
    return this.saving(() => this.prisma.segment.delete({ where: { id }, select: { id: true } }));
  }

  private async size(rule: unknown): Promise<number> {
    return this.prisma.customer.count({ where: await segmentFilter(this.prisma, rule) });
  }

  private async saving(write: () => Promise<{ id: string }>): Promise<{ id: string }> {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That segment name is already used');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Not found');
      }
      throw error;
    }
  }
}
