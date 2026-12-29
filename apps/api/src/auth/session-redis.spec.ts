import { connectSessionRedis, resolveRedisUrl } from './session-redis';
import { getSessionCookieOptions } from './session.config';

describe('konfigurasi sesi', () => {
  const asal = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = asal;
  });

  it('memakai REDIS_URL bila diisi', () => {
    expect(resolveRedisUrl({ REDIS_URL: 'redis://x:6379' })).toBe(
      'redis://x:6379',
    );
  });

  it.each([
    { NODE_ENV: 'production' },
    { NODE_ENV: 'production', USE_DEMO_DATA: 'true' },
    { NODE_ENV: 'development' },
  ])('menolak start tanpa REDIS_URL: %o', (env) => {
    expect(() => resolveRedisUrl(env)).toThrow('REDIS_URL');
  });

  it('mengizinkan memori hanya untuk mode demo non-production', () => {
    expect(resolveRedisUrl({ USE_DEMO_DATA: 'true' })).toBeNull();
  });

  it('gagal, bukan beralih ke memori, bila Redis tidak bisa dihubungi', async () => {
    await expect(connectSessionRedis('redis://127.0.0.1:1')).rejects.toThrow();
  }, 15_000);

  it.each([
    ['production', true],
    ['development', false],
  ])('cookie %s: secure=%s dan httpOnly', (mode, secure) => {
    process.env.NODE_ENV = mode;
    expect(getSessionCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure,
    });
  });
});
