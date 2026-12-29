import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { SessionRedis, SessionRedisClient } from './../src/auth/session-redis';
import {
  configureSessionAndPassport,
  SESSION_PREFIX,
  SESSION_TTL_MS,
} from './../src/auth/session.config';

// Butuh Redis asli; dilewati bila REDIS_URL kosong
const describeRedis = process.env.REDIS_URL ? describe : describe.skip;

describeRedis('Sesi di Redis (e2e)', () => {
  let a: INestApplication<App>;
  let b: INestApplication<App>;
  let redis: SessionRedisClient;

  async function buatApp() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    configureSessionAndPassport(app);
    await app.init();
    return app;
  }

  const kunci = (cookie: string) =>
    SESSION_PREFIX +
    decodeURIComponent(cookie.split(';')[0].split('=')[1])
      .slice(2)
      .split('.')[0];

  const login = (app: INestApplication<App>, password = 'operator123') =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'operator', password });

  const me = (app: INestApplication<App>, cookie: string) =>
    request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie);

  const cookieDari = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

  beforeAll(async () => {
    process.env.USE_DEMO_DATA = 'true';
    process.env.SESSION_SECRET = 'test-session-secret';
    a = await buatApp();
    b = await buatApp();
    redis = a.get(SessionRedis).client!;
  });

  afterAll(async () => {
    await a.close();
    await b.close();
  });

  it('login gagal tidak membuat sesi', async () => {
    const res = await login(a, 'salah-sekali').expect(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('login membuat sesi ber-TTL, dikenali instance lain, hilang saat logout', async () => {
    const cookie = cookieDari(await login(a).expect(200));
    const ttl = await redis.pTTL(kunci(cookie));
    expect(ttl).toBeGreaterThan(SESSION_TTL_MS - 10_000);
    expect(ttl).toBeLessThanOrEqual(SESSION_TTL_MS);

    await me(b, cookie).expect(200);
    await request(b.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', cookie)
      .expect(200);

    expect(await redis.exists(kunci(cookie))).toBe(0);
    await me(a, cookie).expect(401);
  });

  it('request tidak memperpanjang TTL', async () => {
    const cookie = cookieDari(await login(a).expect(200));
    await redis.pExpire(kunci(cookie), 60_000);
    await me(a, cookie).expect(200);
    expect(await redis.pTTL(kunci(cookie))).toBeLessThanOrEqual(60_000);
    await redis.del(kunci(cookie));
  });

  it('login ulang mengganti ID sesi (anti session fixation)', async () => {
    const lama = cookieDari(await login(a).expect(200));
    const baru = cookieDari(await login(a).set('Cookie', lama).expect(200));
    expect(baru).not.toBe(lama);
    await me(a, lama).expect(401);
    await me(a, baru).expect(200);
    await redis.del(kunci(baru));
  });

  it('sesi kedaluwarsa ditolak', async () => {
    const cookie = cookieDari(await login(a).expect(200));
    await redis.pExpire(kunci(cookie), 1);
    await new Promise((r) => setTimeout(r, 20));
    await me(a, cookie).expect(401);
  });

  it('sesi bertahan setelah API restart', async () => {
    const cookie = cookieDari(await login(a).expect(200));
    await a.close();
    a = await buatApp();
    redis = a.get(SessionRedis).client!;
    await me(a, cookie).expect(200);
    await redis.del(kunci(cookie));
  });
});
