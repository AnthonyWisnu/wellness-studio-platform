import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { DatedPageFilter, SearchPageFilter } from '../../shared/dto/pagination.dto';

export type ExportFormat = 'csv' | 'xlsx';

export class FinancePageFilter extends SearchPageFilter {}

export class WalletExportFilter extends FinancePageFilter {
  @ApiPropertyOptional({ enum: ['csv', 'xlsx'] })
  @IsOptional()
  @IsIn(['csv', 'xlsx'])
  format?: ExportFormat;
}

export class BookingFilter extends DatedPageFilter {
  @ApiPropertyOptional({ enum: ['pending_payment', 'confirmed', 'cancelled', 'expired'] })
  @IsOptional()
  @IsIn(['pending_payment', 'confirmed', 'cancelled', 'expired'])
  status?: string;
}

export class BookingExportFilter extends BookingFilter {
  @ApiPropertyOptional({ enum: ['csv', 'xlsx'] })
  @IsOptional()
  @IsIn(['csv', 'xlsx'])
  format?: ExportFormat;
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

export class PaymentExportFilter extends PaymentFilter {
  @ApiPropertyOptional({ enum: ['csv', 'xlsx'] })
  @IsOptional()
  @IsIn(['csv', 'xlsx'])
  format?: ExportFormat;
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

export class LedgerExportFilter extends LedgerFilter {
  @ApiPropertyOptional({ enum: ['csv', 'xlsx'] })
  @IsOptional()
  @IsIn(['csv', 'xlsx'])
  format?: ExportFormat;
}

export class WithdrawalExportFilter {
  @ApiPropertyOptional({ enum: ['pending', 'completed', 'rejected'] })
  @IsOptional()
  @IsIn(['pending', 'completed', 'rejected'])
  status?: 'pending' | 'completed' | 'rejected';

  @ApiPropertyOptional({ example: 'ayu' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-09-01' })
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-09-30' })
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional({ enum: ['csv', 'xlsx'] })
  @IsOptional()
  @IsIn(['csv', 'xlsx'])
  format?: ExportFormat;
}

export class WorkbookExportFilter {
  @ApiPropertyOptional({ format: 'date', example: '2026-09-01' })
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-09-30' })
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}
