import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsString, Length } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({ writeOnly: true, description: 'Kata sandi saat ini untuk verifikasi pemilik akun' })
  @IsString()
  @Length(1, 128)
  password!: string;

  @ApiProperty({ example: 'HAPUS AKUN', description: 'Frasa konfirmasi eksplisit: HAPUS AKUN' })
  @IsString()
  @Equals('HAPUS AKUN', { message: 'Ketik HAPUS AKUN secara tepat untuk mengonfirmasi penghapusan akun' })
  confirmText!: string;
}
