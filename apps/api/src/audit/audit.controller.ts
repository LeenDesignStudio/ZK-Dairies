import { Controller, Get, Inject, Query } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { AuditService } from './audit.service.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const filterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  userId: z.string().trim().min(1).optional(),
  method: z.enum(['POST', 'PUT', 'PATCH', 'DELETE']).optional(),
  from: day.optional(),
  to: day.optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

@Controller('audit')
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  @RequirePermission('audit.read')
  list(@Query() query: unknown): ReturnType<AuditService['page']> {
    const { page, ...filter } = parseBody(filterSchema, query);
    return this.audit.page(filter, page);
  }

  @Get('export')
  @RequirePermission('audit.read')
  exportLog(@Query() query: unknown): Promise<{ csv: string }> {
    const { page: _page, ...filter } = parseBody(filterSchema, query);
    return this.audit.exportCsv(filter);
  }
}
