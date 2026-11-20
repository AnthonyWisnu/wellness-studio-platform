import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { MeController } from './controllers/me.controller';
import { AuthenticatedAvatarController } from './controllers/avatar.controller';
import { PrivacyController } from './controllers/privacy.controller';
import { ProfileService } from './services/profile.service';
import { PrivacyService } from './services/privacy.service';
import { MembershipPurchasesController, MembershipPurchasesService } from './membership-purchases';

@Module({
  imports: [PaymentsModule],
  controllers: [MeController, AuthenticatedAvatarController, PrivacyController, MembershipPurchasesController],
  providers: [ProfileService, PrivacyService, MembershipPurchasesService],
})
export class MembershipModule {}
