import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { DatedPageFilter, SearchPageFilter } from '../../shared/dto/pagination.dto';

export class FinancePageFilter extends SearchPageFilter {}

export class BookingFilter extends DatedPageFilter {
  @ApiPropertyOptional({ enum: ['pending_payment', 'confirmed', 'cancelled', 'expired'] })
  @IsOptional()
  @IsIn(['pending_payment', 'confirmed', 'cancelled', 'expired'])
  status?: string;
}

export class PaymentFilter extends DatedPageFilter {
  @ApiPropertyOptional({ enum: ['pending', 'success', 'failed', 'expired'] })
  @IsOptional()
  @IsIn(['pending', 'success', 'failed', 'expired'])
  status?: string;

  @ApiPropertyOptional({ enum: ['class', 'package', 'event'] })
  @IsOptional()
  @IsIn(['class', 'package', 'event'])
  kind?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  needsReview?: 'true' | 'false';
}

export class LedgerFilter extends DatedPageFilter {
  @ApiPropertyOptional({
    enum: [
      'class_refund',
      'late_payment',
      'class_purchase',
      'reservation_release',
      'correction',
      'payout_withdrawal',
      'payout_refund',
    ],
  })
  @IsOptional()
  @IsIn([
    'class_refund',
    'late_payment',
    'class_purchase',
    'reservation_release',
    'correction',
    'payout_withdrawal',
    'payout_refund',
  ])
  kind?: string;
}
