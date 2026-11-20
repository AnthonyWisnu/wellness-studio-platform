import { Db } from '../src/shared/db';
import { hashPassword } from '../src/shared/security';

export type ProvisionOwnerInput = {
  email: string;
  confirm: string;
  password: string;
};

/**
 * Menyiapkan atau memulihkan akun superadmin pemilik studio melalui CLI operator lokal.
 * Memastikan akun dibuka kembali (`disabled_at = NULL`), lockout login dihapus (`auth_login_attempts`),
 * seluruh sesi lama dicabut, dan kata sandi sementara berlaku 24 jam.
 */
export async function provisionOwnerAccount(
  db: Pick<Db, 'transaction'>,
  input: ProvisionOwnerInput,
): Promise<{ userId: string }> {
  const email = input.email.trim().toLowerCase();
  const confirm = input.confirm.trim().toLowerCase();
  const password = input.password;

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !password ||
    password.length < 16 ||
    password.length > 128
  ) {
    throw new Error(
      'Isi PROVISION_OWNER_EMAIL dan PROVISION_OWNER_PASSWORD (16-128 karakter) melalui environment operator',
    );
  }
  if (confirm !== email) {
    throw new Error('PROVISION_OWNER_CONFIRM harus sama dengan email owner yang dipulihkan');
  }

  const hash = await hashPassword(password);
  return db.transaction(async (client) => {
    const user = await client.query<{ id: string }>(
      `INSERT INTO app_users(
         email, full_name, role, password_hash, password_change_required,
         disabled_at, temporary_password_expires_at
       )
       VALUES($1, 'Owner Studio', 'superadmin', $2, true, NULL, now() + interval '24 hours')
       ON CONFLICT(email) DO UPDATE
         SET role = 'superadmin',
             password_hash = $2,
             password_change_required = true,
             disabled_at = NULL,
             temporary_password_expires_at = now() + interval '24 hours',
             updated_at = now()
       RETURNING id`,
      [email, hash],
    );
    await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [user.rows[0].id]);
    await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [email]);
    await client.query(
      `INSERT INTO audit_logs(target_user_id, action, reason)
       VALUES($1, 'operator_provision_owner', 'Pemulihan operator melalui CLI')`,
      [user.rows[0].id],
    );
    return { userId: user.rows[0].id };
  });
}

// CLI provisioning operator lokal; tidak diekspos melalui HTTP atau dijalankan otomatis oleh migrasi.
async function main() {
  const db = new Db();
  try {
    await provisionOwnerAccount(db, {
      email: process.env.PROVISION_OWNER_EMAIL ?? '',
      confirm: process.env.PROVISION_OWNER_CONFIRM ?? '',
      password: process.env.PROVISION_OWNER_PASSWORD ?? '',
    });
    process.stdout.write(
      'Owner disiapkan dan dibuka kuncinya. Masuk dan ganti kata sandi sementara dalam 24 jam. Tidak ada kredensial yang dicetak.\n',
    );
  } finally {
    delete process.env.PROVISION_OWNER_PASSWORD;
    await db.onModuleDestroy();
  }
}

if (require.main === module) {
  void main().catch(() => {
    process.stderr.write(
      'Provisioning owner gagal. Periksa input operator dan koneksi database; kredensial tidak dicetak.\n',
    );
    process.exitCode = 1;
  });
}
