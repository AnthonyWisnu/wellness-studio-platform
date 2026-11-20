import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class LockerDto {
  @ApiProperty({ example: 'A-01' })
  @IsString()
  @MaxLength(32)
  code!: string;
}

export class LockerStatusDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  active!: boolean;
}

export class BatchLockerDto {
  @ApiProperty({ example: 'A-' })
  @IsString()
  @MaxLength(10)
  prefix!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(999)
  startNum!: number;

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(1)
  @Max(999)
  endNum!: number;
}

export class AssignDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string;
}

export class MemberSearch {
  @ApiPropertyOptional({ example: 'ayu' })
  @IsString()
  @MaxLength(100)
  q = '';
}
