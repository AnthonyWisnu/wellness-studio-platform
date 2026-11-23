import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { TrimString } from '../shared/validators/input-helpers';

export class UpdateLegalSettingsDto {
  @ApiProperty({ enum: ['draft', 'approved'] })
  @IsIn(['draft', 'approved'])
  legalStatus!: 'draft' | 'approved';

  @ApiProperty({ example: 'DRAF untuk ditinjau konsultan hukum, belum disahkan' })
  @TrimString()
  @IsString()
  @Length(3, 200)
  legalStatusBanner!: string;

  @ApiProperty({ example: 'PT Tirta Rasa Wellness Bali' })
  @TrimString()
  @IsString()
  @Length(2, 160)
  legalEntityName!: string;

  @ApiProperty({ example: '1234567890123' })
  @TrimString()
  @IsString()
  @MaxLength(80)
  nib!: string;

  @ApiProperty({ example: '01.234.567.8-901.000' })
  @TrimString()
  @IsString()
  @MaxLength(80)
  npwp!: string;

  @ApiProperty({ example: 'OSS-BADUNG-2026-001' })
  @TrimString()
  @IsString()
  @MaxLength(120)
  businessLicenseNumber!: string;

  @ApiProperty({ example: 'PSE-KOMDIGI-2026-001' })
  @TrimString()
  @IsString()
  @MaxLength(120)
  pseRegistrationNumber!: string;

  @ApiProperty({ example: 'Kabupaten Badung, Provinsi Bali, Republik Indonesia' })
  @TrimString()
  @IsString()
  @Length(3, 160)
  jurisdiction!: string;

  @ApiProperty({ example: 'Non-PKP / Pajak final UMKM 0,5%' })
  @TrimString()
  @IsString()
  @Length(3, 200)
  taxStatus!: string;

  @ApiProperty({ example: 'Ni Made Sari' })
  @TrimString()
  @IsString()
  @Length(2, 120)
  pdpPicName!: string;

  @ApiProperty({ example: 'Penanggung Jawab Pelindungan Data Pribadi (PIC UU PDP)' })
  @TrimString()
  @IsString()
  @Length(2, 140)
  pdpPicRole!: string;

  @ApiProperty({ example: 'privasi@studioanda.id' })
  @TrimString()
  @IsEmail()
  @MaxLength(160)
  pdpPicEmail!: string;

  @ApiProperty({ example: '+62 811 2233 4455' })
  @TrimString()
  @IsString()
  @MaxLength(40)
  pdpPicPhone!: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  analyticsCookiesEnabled!: boolean;
}

export class LegalClauseDto {
  @ApiProperty({ example: '1. Pengendali Data dan Dasar Pemrosesan (UU PDP)' })
  @TrimString()
  @IsString()
  @Length(2, 200)
  title!: string;

  @ApiProperty({ example: '{{legalEntityName}} bertindak sebagai Pengendali Data Pribadi.' })
  @TrimString()
  @IsString()
  @Length(5, 8000)
  body!: string;

  @ApiPropertyOptional({ example: 'Verifikasi konsultan hukum terkait jangka waktu retensi.' })
  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(2000)
  riskReviewNote?: string;
}

export class PublishLegalDocumentDto {
  @ApiProperty({ example: 'Kebijakan Privasi {{brandName}}' })
  @TrimString()
  @IsString()
  @Length(3, 200)
  title!: string;

  @ApiProperty({ example: 'Berlaku untuk layanan {{brandName}} ({{legalEntityName}}).' })
  @TrimString()
  @IsString()
  @Length(5, 4000)
  intro!: string;

  @ApiProperty({ type: [LegalClauseDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => LegalClauseDto)
  clauses!: LegalClauseDto[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  legalBasis!: string[];

  @ApiPropertyOptional({ example: 'Menyesuaikan masa retensi kesehatan dan email PIC UU PDP' })
  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(300)
  changeNote?: string;
}
