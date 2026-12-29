import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService (Kelola Akun Admin)', () => {
  let service: UsersService;
  let demo: DemoStore;

  beforeEach(() => {
    const prismaMock = { useDemoMode: true } as unknown as PrismaService;
    demo = new DemoStore();
    service = new UsersService(prismaMock, demo);
  });

  it('lists active accounts without exposing password_hash', async () => {
    const users = await service.findAll();
    expect(users).toHaveLength(4);
    expect(users[0]).not.toHaveProperty('password_hash');
  });

  it('creates a new account with bcrypt hash and logs TAMBAH_PENGGUNA', async () => {
    const created = await service.create(
      {
        nama: 'Budi Operator',
        username: 'Budi.Op',
        password: 'password123',
        peran: 'OPERATOR',
      },
      1,
    );

    expect(created.username).toBe('budi.op');
    expect(created.peran).toBe('OPERATOR');
    expect(created.status_aktif).toBe(true);

    const raw = demo.pengguna.find((u) => u.id === created.id);
    expect(raw?.password_hash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare('password123', raw!.password_hash)).toBe(true);

    const logs = await service.listLogs();
    expect(logs[0]?.aksi).toBe('TAMBAH_PENGGUNA');
  });

  it('rejects duplicate username with ConflictException', async () => {
    await expect(
      service.create(
        {
          nama: 'Duplikat',
          username: 'admin',
          password: 'password123',
          peran: 'OPERATOR',
        },
        1,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects whitespace-only password on create and update', async () => {
    await expect(
      service.create(
        {
          nama: 'User Spasi',
          username: 'user.spasi',
          password: '      ',
          peran: 'OPERATOR',
        },
        1,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.update(
        2,
        { nama: 'Operator KWT', password: '      ' },
        1,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates nama and peran and logs UBAH_PENGGUNA', async () => {
    const updated = await service.update(
      2,
      { nama: 'Operator Baru', peran: 'PENGURUS' },
      1,
    );
    expect(updated.nama).toBe('Operator Baru');
    expect(updated.peran).toBe('PENGURUS');

    const logs = await service.listLogs();
    expect(logs[0]?.aksi).toBe('UBAH_PENGGUNA');
    expect(logs[0]?.data_lama).toMatchObject({ nama: 'Operator KWT', peran: 'OPERATOR' });
    expect(logs[0]?.data_baru).toMatchObject({ nama: 'Operator Baru', peran: 'PENGURUS' });
  });

  it('blocks admin from demoting or deleting their own account', async () => {
    await expect(
      service.update(1, { peran: 'OPERATOR' }, 1),
    ).rejects.toThrow(BadRequestException);

    await expect(service.delete(1, 1)).rejects.toThrow(BadRequestException);
  });

  it('soft deletes an account, hides it from findAll, and logs HAPUS_PENGGUNA', async () => {
    await expect(service.delete(4, 1)).resolves.toEqual({
      id: 4,
      deleted: true,
    });

    const users = await service.findAll();
    expect(users.find((u) => u.id === 4)).toBeUndefined();

    const raw = demo.pengguna.find((u) => u.id === 4);
    expect(raw?.deleted_at).toBeTruthy();
    expect(raw?.deleted_by).toBe(1);
    expect(raw?.status_aktif).toBe(false);

    const logs = await service.listLogs();
    expect(logs[0]?.aksi).toBe('HAPUS_PENGGUNA');

    await expect(service.delete(4, 1)).rejects.toThrow(NotFoundException);
  });
});
