import * as bcrypt from 'bcryptjs';
import { provisionAdmin } from '../../../../prisma/provision-admin';

describe('provisionAdmin', () => {
  const env = {
    INITIAL_ADMIN_USERNAME: 'Kepala.Admin',
    INITIAL_ADMIN_PASSWORD: 'sandi-uji-yang-panjang',
  };
  let users: Record<string, unknown>[];
  let prisma: Parameters<typeof provisionAdmin>[0];

  beforeEach(() => {
    users = [];
    prisma = {
      pengguna: {
        findFirst: jest.fn(() =>
          Promise.resolve(users.find((u) => u.peran === 'ADMIN') ?? null),
        ),
        findUnique: jest.fn(({ where }: { where: { username: string } }) =>
          Promise.resolve(
            users.find((u) => u.username === where.username) ?? null,
          ),
        ),
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const row = { id: users.length + 1, ...data };
          users.push(row);
          return Promise.resolve(row);
        }),
      },
    } as unknown as Parameters<typeof provisionAdmin>[0];
  });

  it('menolak bila kredensial tidak diisi', async () => {
    await expect(provisionAdmin(prisma, {})).rejects.toThrow('wajib diisi');
    expect(users).toHaveLength(0);
  });

  it('menolak password pendek tanpa menampilkannya', async () => {
    const error = (await provisionAdmin(prisma, {
      ...env,
      INITIAL_ADMIN_PASSWORD: 'pendek123',
    }).catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('minimal 12');
    expect(error.message).not.toContain('pendek123');
  });

  it('menyimpan hash, dan jalan kedua tidak membuat atau mereset akun', async () => {
    const log = jest.spyOn(console, 'log');
    await expect(provisionAdmin(prisma, env)).resolves.toEqual({
      id: 1,
      created: true,
    });
    const hash = users[0].password_hash as string;
    expect(users[0].username).toBe('kepala.admin');
    expect(await bcrypt.compare(env.INITIAL_ADMIN_PASSWORD, hash)).toBe(true);

    await expect(
      provisionAdmin(prisma, {
        ...env,
        INITIAL_ADMIN_PASSWORD: 'sandi-lain-yang-panjang',
      }),
    ).resolves.toEqual({ id: 1, created: false });
    expect(users).toHaveLength(1);
    expect(users[0].password_hash).toBe(hash);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('tidak mengubah akun non-admin yang username-nya sama', async () => {
    users.push({ id: 1, username: 'kepala.admin', peran: 'OPERATOR' });
    await expect(provisionAdmin(prisma, env)).rejects.toThrow('sudah dipakai');
    expect(users).toHaveLength(1);
  });
});
