import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsOptional, IsString, Length } from 'class-validator';

export class AttendanceDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  present!: boolean;
}

export class CorrectionDto extends AttendanceDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @Length(5, 500)
  reason!: string;
}

export class CheckInDto {
  @ApiProperty({ example: 'b210d394-1909-4c41-82bb-040920cd65b6' })
  @IsString()
  @Length(1, 80)
  bookingId!: string;
}

export class CoachSessionFilter {
  @ApiPropertyOptional({ format: 'date', example: '2026-09-25' })
  @IsOptional()
  @IsDateString()
  date?: string;
}
