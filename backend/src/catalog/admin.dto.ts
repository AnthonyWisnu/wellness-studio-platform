import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator';

const MAX_PRICE_IDR = 1_000_000_000;
const TIME_HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ClassTypeDto {
  @ApiProperty({ example: 'Gentle Flow' })
  @IsString() @Length(2, 120) title!: string;
  @ApiProperty({ example: 'Yoga' })
  @IsString() @Length(2, 80) category!: string;
  @ApiProperty({ enum: ['beginner', 'intermediate_1', 'intermediate_2'] })
  @IsIn(['beginner', 'intermediate_1', 'intermediate_2']) level!: string;
  @ApiProperty({ example: 'Gerak perlahan dan napas sadar.' })
  @IsString() @MaxLength(2000) description!: string;
  @ApiProperty({ example: 60 })
  @IsInt() @Min(15) @Max(480) durationMinutes!: number;
  @ApiProperty({ example: 12 })
  @IsInt() @Min(1) @Max(500) defaultCapacity!: number;
  @ApiProperty({ example: 75000 })
  @IsInt() @Min(0) @Max(MAX_PRICE_IDR) defaultPriceIdr!: number;
}
export class ClassTypeStatusDto {
  @ApiProperty({ example: true })
  @IsBoolean() active!: boolean;
}
export class PolicyDto {
  @ApiProperty({ example: 7 })
  @IsInt() @Min(1) @Max(90) guestScheduleDays!: number;
  @ApiProperty({ example: 30 })
  @IsInt() @Min(1) @Max(180) memberScheduleDays!: number;
  @ApiProperty({ example: 30 })
  @IsInt() @Min(0) @Max(10080) bookingCutoffMinutes!: number;
  @ApiProperty({ example: 60 })
  @IsInt() @Min(0) @Max(10080) cancellationCutoffMinutes!: number;
  @ApiProperty({ example: 15 })
  @IsInt() @Min(1) @Max(60) seatHoldMinutes!: number;
  @ApiProperty({ example: 8 })
  @IsInt() @Min(0) @Max(100) monthlyClassQuota!: number;
  @ApiProperty({ example: true })
  @IsBoolean() lockerEnabled!: boolean;
  @ApiPropertyOptional({ example: 90, minimum: 1, maximum: 3650 })
  @IsOptional()
  @IsInt() @Min(1) @Max(3650)
  healthRetentionDays?: number;
  @ApiPropertyOptional({ example: 10000, minimum: 1000, maximum: 10000000 })
  @IsOptional()
  @IsInt() @Min(1000) @Max(10000000)
  minWithdrawalIdr?: number;
  @ApiPropertyOptional({ example: 'WEL' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 6)
  @Matches(/^[A-Za-z0-9]{2,6}$/, {
    message: 'Prefix kode pesanan hanya boleh 2-6 karakter huruf atau angka',
  })
  bookingCodePrefix?: string;
}
export class SessionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID() classTypeId!: string;
  @ApiProperty({ format: 'uuid' })
  @IsUUID() coachId!: string;
  @ApiProperty({ format: 'date', example: '2026-09-27' })
  @IsDateString() localDate!: string;
  @ApiProperty({ example: '09:00' })
  @IsString() @Matches(TIME_HH_MM, { message: 'Jam harus berformat HH:mm' }) localStartTime!: string;
  @ApiProperty({ example: 12 })
  @IsInt() @Min(1) @Max(500) capacity!: number;
  @ApiProperty({ example: 75000 })
  @IsInt() @Min(0) @Max(MAX_PRICE_IDR) priceIdr!: number;
}
export class AdminSessionFilter { @ApiPropertyOptional({ format: 'date', example: '2026-09-25' }) @IsOptional() @IsDateString() date?: string; }
export class ExecutiveMetricsQueryDto {
  @ApiPropertyOptional({ enum: ['1', 'true', '0', 'false'], description: 'Lewati cache 30 detik jika bernilai 1 atau true' })
  @IsOptional()
  @IsIn(['1', 'true', '0', 'false'])
  fresh?: string;
}
export class PackageDto {
  @ApiProperty({ example: 1 })
  @IsInt() @Min(1) @Max(36) durationMonths!: number;
  @ApiProperty({ example: 450000 })
  @IsInt() @Min(0) @Max(MAX_PRICE_IDR) priceIdr!: number;
}
export class PackageChangeDto {
  @ApiProperty({ example: 450000 })
  @IsInt() @Min(0) @Max(MAX_PRICE_IDR) priceIdr!: number;
  @ApiProperty({ example: true })
  @IsBoolean() active!: boolean;
}
export class ScheduleRuleDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID() classTypeId!: string;
  @ApiProperty({ format: 'uuid' })
  @IsUUID() coachId!: string;
  @ApiProperty({ example: '09:00' })
  @IsString() @Matches(TIME_HH_MM, { message: 'Jam harus berformat HH:mm' }) localStartTime!: string;
  @ApiProperty({ example: 12 })
  @IsInt() @Min(1) @Max(500) capacity!: number;
  @ApiProperty({ example: 75000 })
  @IsInt() @Min(0) @Max(MAX_PRICE_IDR) priceIdr!: number;
  @ApiProperty({ minimum: 1, maximum: 7, description: 'Senin=1, Minggu=7' })
  @IsInt() @Min(1) @Max(7) isoWeekday!: number;
  @ApiProperty({ format: 'date', example: '2026-09-27' })
  @IsDateString() startsOn!: string;
  @ApiProperty({ format: 'date', example: '2026-12-27' })
  @IsDateString() endsOn!: string;
}

export class UpdateScheduleRuleDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional() @IsUUID() coachId?: string;
  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional() @IsString() @Matches(TIME_HH_MM, { message: 'Jam harus berformat HH:mm' }) localStartTime?: string;
  @ApiPropertyOptional({ example: 12 })
  @IsOptional() @IsInt() @Min(1) @Max(500) capacity?: number;
  @ApiPropertyOptional({ example: 75000 })
  @IsOptional() @IsInt() @Min(0) @Max(MAX_PRICE_IDR) priceIdr?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 7, description: 'Senin=1, Minggu=7' })
  @IsOptional() @IsInt() @Min(1) @Max(7) isoWeekday?: number;
  @ApiPropertyOptional({ example: true })
  @IsOptional() @IsBoolean() active?: boolean;
}
