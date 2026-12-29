import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const guard = new RolesGuard({
    getAllAndOverride: () => ['ADMIN', 'PENGURUS', 'PEMBINA'],
  } as unknown as Reflector);
  const context = (user: unknown) =>
    ({
      getHandler: () => null,
      getClass: () => null,
      // Peran kiriman client di query/body/header harus diabaikan
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          query: { peran: 'ADMIN' },
          body: { peran: 'ADMIN' },
          headers: { 'x-peran': 'ADMIN' },
        }),
      }),
    }) as unknown as ExecutionContext;

  it.each(['ADMIN', 'PENGURUS', 'PEMBINA'])('mengizinkan %s', (peran) => {
    expect(guard.canActivate(context({ peran }))).toBe(true);
  });

  it.each([
    ['OPERATOR', { peran: 'OPERATOR' }],
    ['peran tidak dikenal', { peran: 'TAMU' }],
    ['tanpa peran', {}],
    ['tanpa user', undefined],
  ])('menolak %s', (_, user) => {
    expect(() => guard.canActivate(context(user))).toThrow();
  });
});
