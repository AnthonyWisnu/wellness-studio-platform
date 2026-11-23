import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { ArchiveFilterMode } from '../utils/soft-delete';

export class ArchiveQueryDto {
  @ApiPropertyOptional({
    enum: ['active', 'archived', 'all'],
    default: 'active',
    description: 'Filter tampilan data aktif, terarsip, atau keduanya',
  })
  @IsOptional()
  @IsIn(['active', 'archived', 'all'])
  archived?: ArchiveFilterMode;
}
