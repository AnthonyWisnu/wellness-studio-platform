import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { IsGoogleMapsHttpsUrl } from '../shared/validators/input-helpers'

export class CreateActivityDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  id?: string

  @ApiPropertyOptional({ format: 'date', description: 'Tanggal kegiatan di dalam rentang event. Wajib untuk event multi-hari.' })
  @IsOptional()
  @IsDateString()
  localDate?: string

  @ApiProperty({ example: 'Sunrise Yoga Flow' })
  @IsString()
  @Length(2, 120)
  title!: string

  @ApiPropertyOptional({ example: 'Yoga' })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  category?: string

  @ApiPropertyOptional({ example: 'Nadia Putri' })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  coachName?: string

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  classTypeId?: string

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  coachId?: string

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isGuestCoach?: boolean

  @ApiPropertyOptional({ example: 'Bima Satria (Tamu)' })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  guestCoachName?: string

  @ApiProperty({ example: '06:30' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Jam mulai harus berformat HH:mm' })
  startTime!: string

  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Jam selesai harus berformat HH:mm' })
  endTime!: string

  @ApiProperty({ example: 25 })
  @IsInt()
  @Min(1)
  @Max(1000)
  capacity!: number

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000000)
  priceIdr?: number
}

export class CreateEventDto {
  @ApiProperty({ example: 'Sunrise Yoga & Wellness Gathering' })
  @IsString()
  @Length(3, 150)
  title!: string

  @ApiPropertyOptional({ example: 'sunrise-gathering' })
  @IsOptional()
  @IsString()
  @Length(3, 120)
  slug?: string

  @ApiPropertyOptional({ example: 'Event komunitas terbuka menyambut akhir tahun.' })
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string

  @ApiProperty({ example: 'Pantai Sanur, Denpasar' })
  @IsString()
  @Length(2, 150)
  locationName!: string

  @ApiPropertyOptional({ example: 'Jl. Cemara, Sanur, Denpasar Selatan' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  locationAddress?: string

  @ApiPropertyOptional({ example: 'https://maps.app.goo.gl/example' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @IsGoogleMapsHttpsUrl()
  locationMapsUrl?: string

  @ApiProperty({ example: '2026-12-19' })
  @IsDateString()
  startDate!: string

  @ApiProperty({ example: '2026-12-19' })
  @IsDateString()
  endDate!: string

  @ApiPropertyOptional({ enum: ['draft', 'published', 'completed', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'published', 'completed', 'cancelled'])
  status?: 'draft' | 'published' | 'completed' | 'cancelled'

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  bannerMediaId?: string

  @ApiProperty({ type: [CreateActivityDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CreateActivityDto)
  activities!: CreateActivityDto[]
}

export class RegisterEventDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  activityId!: string

  @ApiProperty({ example: 'Budi Santoso' })
  @IsString()
  @Length(2, 100)
  guestName!: string

  @ApiProperty({ example: 'budi@example.com' })
  @IsEmail()
  guestEmail!: string

  @ApiPropertyOptional({ example: '081234567890' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  guestPhone?: string

  @ApiProperty({ example: true, description: 'Persetujuan eksplisit terhadap Syarat & Ketentuan' })
  @IsBoolean()
  @Equals(true, { message: 'Anda harus menyetujui Syarat & Ketentuan sebelum mendaftar kegiatan' })
  acceptedTerms!: boolean

  @ApiProperty({ example: true, description: 'Persetujuan eksplisit terhadap Kebijakan Privasi (UU PDP)' })
  @IsBoolean()
  @Equals(true, { message: 'Anda harus menyetujui Kebijakan Privasi sebelum mendaftar kegiatan' })
  acceptedPrivacy!: boolean
}
