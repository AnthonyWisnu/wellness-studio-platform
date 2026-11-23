import { Module } from '@nestjs/common';
import { SharedModule } from './shared/shared.module';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { BookingModule } from './booking/booking.module';
import { FinanceModule } from './finance/finance.module';
import { AttendanceModule } from './attendance/attendance.module';
import { ContentModule } from './content/content.module';
import { HealthModule } from './health/health.module';
import { LockersModule } from './lockers/lockers.module';
import { MembershipModule } from './membership/membership.module';
import { PaymentsModule } from './payments/payments.module';
import { EventsModule } from './events/events.module';
import { LegalModule } from './legal/legal.module';
import { RateLimitModule } from './shared/rate-limit';

@Module({
  imports: [SharedModule, MailModule, RateLimitModule, AuthModule, CatalogModule, BookingModule, FinanceModule,
    AttendanceModule, ContentModule, HealthModule, LockersModule, MembershipModule, PaymentsModule, EventsModule,
    LegalModule],
})
export class AppModule {}
