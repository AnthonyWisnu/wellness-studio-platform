import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { TrimString } from '../../shared/validators/input-helpers';

export class WithdrawalFilterDto {
  @ApiPropertyOptional({ enum: ['pending', 'completed', 'rejected'] })
  @IsOptional()
  @IsIn(['pending', 'completed', 'rejected'])
  status?: 'pending' | 'completed' | 'rejected';
}

export class CreateWithdrawalDto {
  @ApiProperty({ example: 50000, minimum: 10000 })
  @IsInt()
  @Min(10000)
  @Max(100000000)
  amountIdr!: number;

  @ApiProperty({ enum: ['bank', 'ewallet'] })
  @IsIn(['bank', 'ewallet'])
  destinationType!: 'bank' | 'ewallet';

  @ApiProperty({ example: 'BCA' })
  @TrimString()
  @IsString()
  @Length(2, 30)
  providerCode!: string;

  @ApiProperty({ example: '1234567890' })
  @TrimString()
  @IsString()
  @Length(4, 50)
  accountNumber!: string;

  @ApiProperty({ example: 'Ayu Lestari' })
  @TrimString()
  @IsString()
  @Length(2, 100)
  accountName!: string;
}

export class CompleteWithdrawalDto {
  @ApiPropertyOptional({ example: 'TRX-BCA-987654' })
  @IsOptional()
  @TrimString()
  @IsString()
  @Length(1, 200)
  transferRefNote?: string;
}

export class RejectWithdrawalDto {
  @ApiProperty({ example: 'Nomor rekening tidak terdaftar atau nama tidak cocok' })
  @TrimString()
  @IsString()
  @Length(3, 300)
  reason!: string;
}
