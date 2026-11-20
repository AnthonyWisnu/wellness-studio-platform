import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { BookingController } from './controllers/booking.controller';
import { BookingService } from './services/booking.service';
import { CancellationsService } from './cancellations';

@Module({
  imports: [PaymentsModule],
  controllers: [BookingController],
  providers: [BookingService, CancellationsService],
  exports: [CancellationsService],
})
export class BookingModule {}
