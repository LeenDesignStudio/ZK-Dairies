import type { HandoverFile } from './export.js';
import { HandoverService } from './handover.service.js';
export declare class HandoverController {
    private readonly handover;
    constructor(handover: HandoverService);
    exportBooks(): Promise<HandoverFile>;
}
//# sourceMappingURL=handover.controller.d.ts.map