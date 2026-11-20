import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PageFilter } from '../../shared/dto/pagination.dto';

export class BookingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sessionId!: string;

  @ApiProperty({ enum: ['quota', 'single'], example: 'single' })
  @IsIn(['quota', 'single'])
  paymentChoice!: 'quota' | 'single';

  @ApiPropertyOptional({ description: 'Bila true, gunakan saldo sebanyak mungkin untuk pembelian satuan.' })
  @IsOptional()
  @IsBoolean()
  useBalance?: boolean;
}

export class BookingListFilter extends PageFilter {}
