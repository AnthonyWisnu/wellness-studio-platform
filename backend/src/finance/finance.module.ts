import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { AdminFinanceController } from './controllers/admin-finance.controller';
import { AdminWithdrawalController } from './controllers/admin-withdrawal.controller';
import { CustomerWithdrawalController } from './controllers/customer-withdrawal.controller';
import { AdminFinanceService } from './services/admin-finance.service';
import { FinanceExportService } from './services/finance-export.service';
import { WithdrawalService } from './services/withdrawal.service';

@Module({
  imports: [PaymentsModule],
  controllers: [AdminFinanceController, AdminWithdrawalController, CustomerWithdrawalController],
  providers: [AdminFinanceService, FinanceExportService, WithdrawalService],
})
export class FinanceModule {}
