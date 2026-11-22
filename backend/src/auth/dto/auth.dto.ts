import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { SearchPageFilter } from '../../shared/dto/pagination.dto';
import { ALLOWED_STAFF_PERMISSIONS } from './staff-permissions.dto';

export class RegisterDto {
  @ApiProperty({ example: 'pelanggan@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Ayu Lestari' })
  @IsString()
  @Length(2, 100)
  fullName!: string;

  @ApiProperty({ minLength: 12, writeOnly: true })
  @IsString()
  @Length(12, 128)
  password!: string;

  @ApiProperty({ example: true, description: 'Persetujuan eksplisit terhadap Syarat & Ketentuan' })
  @IsBoolean()
  @Equals(true, { message: 'Anda harus menyetujui Syarat & Ketentuan sebelum mendaftar' })
  acceptedTerms!: boolean;

  @ApiProperty({ example: true, description: 'Persetujuan eksplisit terhadap Kebijakan Privasi (UU PDP)' })
  @IsBoolean()
  @Equals(true, { message: 'Anda harus menyetujui Kebijakan Privasi sebelum mendaftar' })
  acceptedPrivacy!: boolean;
}

export class LoginDto {
  @ApiProperty({ example: 'pelanggan@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ writeOnly: true })
  @IsString()
  @Length(1, 128)
  password!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ writeOnly: true })
  @IsString()
  @Length(1, 128)
  currentPassword!: string;

  @ApiProperty({ minLength: 12, writeOnly: true })
  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'pelanggan@example.com' })
  @IsEmail()
  email!: string;
}

export class CompletePasswordResetDto {
  @ApiProperty({ writeOnly: true })
  @IsString()
  @Length(32, 256)
  token!: string;

  @ApiProperty({ minLength: 12, writeOnly: true })
  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'Peminta memperlihatkan inbox email akun di hadapan admin' })
  @IsString()
  @Length(8, 500)
  verificationNote!: string;
}

export class AccountStatusDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  disabled!: boolean;

  @ApiPropertyOptional({ example: 'Staf sudah tidak aktif bertugas' })
  @IsOptional()
  @IsString()
  @Length(3, 300)
  reason?: string;
}

export class UpdateAccountProfileDto {
  @ApiProperty({ example: 'Putu Mahendra' })
  @IsString()
  @Length(2, 100)
  fullName!: string;

  @ApiProperty({ example: 'staf@studio.example.id' })
  @IsEmail()
  email!: string;
}

export class StaffDto {
  @ApiProperty({ example: 'staf@studio.example.id' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Putu Mahendra' })
  @IsString()
  @Length(2, 100)
  fullName!: string;

  @ApiProperty({ minLength: 12, writeOnly: true })
  @IsString()
  @Length(12, 128)
  password!: string;

  @ApiProperty({ enum: ['coach', 'admin', 'finance', 'superadmin'] })
  @IsString()
  @MaxLength(20)
  role!: 'coach' | 'admin' | 'finance' | 'superadmin';

  @ApiPropertyOptional({ type: [String], enum: ALLOWED_STAFF_PERMISSIONS, isArray: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsIn(ALLOWED_STAFF_PERMISSIONS, { each: true, message: 'Kunci hak akses tidak valid atau tidak dikenal' })
  permissions?: string[];
}

export class AccountFilter extends SearchPageFilter {
  @ApiPropertyOptional({ enum: ['customer', 'coach', 'admin', 'finance', 'superadmin'] })
  @IsOptional()
  @IsIn(['customer', 'coach', 'admin', 'finance', 'superadmin'])
  role?: string;

  @ApiPropertyOptional({ enum: ALLOWED_STAFF_PERMISSIONS })
  @IsOptional()
  @IsIn(ALLOWED_STAFF_PERMISSIONS, { message: 'Kunci hak akses tidak valid atau tidak dikenal' })
  permission?: string;
}
