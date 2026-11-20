import { Module } from '@nestjs/common';
import { PaymentSettingsController } from './payment-settings-controller';
import { PaymentSettings } from './payment-settings';
import { PaymentsController } from './payments-controller';
import { PaymentsService } from './payments';
import { WalletLedgerService } from './services/wallet-ledger.service';
import { PaymentWebhookLogService } from './services/payment-webhook-log.service';

@Module({
  controllers: [PaymentSettingsController, PaymentsController],
  providers: [PaymentSettings, WalletLedgerService, PaymentWebhookLogService, PaymentsService],
  exports: [PaymentSettings, WalletLedgerService, PaymentsService],
})
export class PaymentsModule {}
