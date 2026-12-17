var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import './load-dotenv.js';
import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { BillingModule } from './billing/billing.module.js';
import { BusinessModule } from './business/business.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DispatchModule } from './dispatch/dispatch.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CustomerAuthModule } from './customer-auth/customer-auth.module.js';
import { loadEnv } from './env.js';
import { HandoverModule } from './handover/handover.module.js';
import { HealthModule } from './health/health.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { MeModule } from './me/me.module.js';
import { NotifyModule } from './notify/notify.module.js';
import { OpsModule } from './ops/ops.module.js';
import { PrivacyModule } from './privacy/privacy.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { ReconciliationModule } from './reconciliation/reconciliation.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { RiderAuthModule } from './rider-auth/rider-auth.module.js';
import { RunModule } from './run/run.module.js';
import { RewardsModule } from './rewards/rewards.module.js';
import { RolesModule } from './roles/roles.module.js';
import { HolidaysModule } from './schedule/holidays.module.js';
import { ScheduleModule } from './schedule/schedule.module.js';
import { SecurityModule } from './http/security.module.js';
import { SupportModule } from './support/support.module.js';
import { TopUpModule } from './topups/topup.module.js';
import { UsersModule } from './users/users.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { WhatsAppModule } from './whatsapp/whatsapp.module.js';
loadEnv();
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [
            SecurityModule,
            ProvidersModule,
            HealthModule,
            AuthModule,
            CustomerAuthModule,
            UsersModule,
            RolesModule,
            AuditModule,
            WalletModule,
            TopUpModule,
            RewardsModule,
            NotifyModule,
            MeModule,
            RiderAuthModule,
            RunModule,
            OpsModule,
            WhatsAppModule,
            CustomersModule,
            ScheduleModule,
            HolidaysModule,
            BusinessModule,
            DispatchModule,
            InventoryModule,
            SupportModule,
            BillingModule,
            ReconciliationModule,
            ReportsModule,
            PrivacyModule,
            HandoverModule,
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map