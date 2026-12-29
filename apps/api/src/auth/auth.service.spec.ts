import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PeranType } from '@cookies/shared';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';
import { RolesGuard } from './guards/roles.guard';
import { AuthService } from './services/auth.service';

describe('AuthService (demo mode)', () => {
  let service: AuthService;
  let demoStore: DemoStore;

  beforeEach(() => {
    const prisma = { useDemoMode: true } as PrismaService;
    demoStore = new DemoStore();
    service = new AuthService(prisma, demoStore);
  });

  it('mengembalikan AuthUser tanpa password_hash saat kredensial valid', async () => {
    const user = await service.validateUser('operator', 'operator123');
    expect(user).toEqual({
      id: 2,
      nama: 'Operator KWT',
      username: 'operator',
      peran: 'OPERATOR',
      status_aktif: true,
    });
    expect('password_hash' in user).toBe(false);
  });

  it('mengizinkan login secara case-insensitive terhadap username', async () => {
    const user1 = await service.validateUser('  OPERATOR  ', 'operator123');
    const user2 = await service.validateUser('Operator', 'operator123');
    expect(user1.username).toBe('operator');
    expect(user2.username).toBe('operator');
  });

  it('menolak kata sandi salah dengan UnauthorizedException', async () => {
    await expect(service.validateUser('operator', 'salah123')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('menolak username yang tidak ditemukan dengan UnauthorizedException', async () => {
    await expect(
      service.validateUser('tidak-ada', 'operator123'),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('menolak akun non-aktif dengan ForbiddenException', async () => {
    const target = demoStore.pengguna.find((u) => u.username === 'operator');
    if (target) {
      target.status_aktif = false;
    }

    await expect(
      service.validateUser('operator', 'operator123'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('menghasilkan hash bcrypt yang aman dan memverifikasinya dengan benar', async () => {
    const hash = await service.hashPassword('rahasia123');
    expect(hash).not.toBe('rahasia123');
    expect(hash.startsWith('$2')).toBe(true);
    await expect(service.verifyPassword('rahasia123', hash)).resolves.toBe(
      true,
    );
    await expect(service.verifyPassword('salah', hash)).resolves.toBe(false);
    await expect(
      service.verifyPassword('rahasia123', 'rahasia123'),
    ).resolves.toBe(false);
  });
});

describe('RolesGuard', () => {
  const createContext = (user?: { peran: PeranType }): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  it('mengizinkan peran yang sesuai', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['ADMIN', 'PENGURUS']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createContext({ peran: 'PENGURUS' }))).toBe(true);
  });

  it('menolak peran yang tidak memiliki akses dengan ForbiddenException', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(createContext({ peran: 'PEMBINA' })),
    ).toThrow(ForbiddenException);
  });

  it('menolak pengguna belum login dengan UnauthorizedException', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createContext(undefined))).toThrow(
      UnauthorizedException,
    );
  });
});
