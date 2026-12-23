import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import {
  configureSessionAndPassport,
  SESSION_COOKIE_NAME,
} from './../src/auth/session.config';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.USE_DEMO_DATA = 'true';
    process.env.SESSION_SECRET = 'test-session-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureSessionAndPassport(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /auth/me tanpa cookie mengembalikan 401', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('POST /auth/login dengan body kosong mengembalikan 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: '', password: '' })
      .expect(400);

    expect(res.body).toHaveProperty('message');
  });

  it('POST /auth/login dengan kata sandi salah mengembalikan 401', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'operator', password: 'password-salah' })
      .expect(401);
  });

  it('alur lengkap login httpOnly cookie -> /auth/me -> logout', async () => {
    const agent = request.agent(app.getHttpServer());

    const loginRes = await agent
      .post('/auth/login')
      .send({ username: 'operator', password: 'operator123' })
      .expect(200);

    const setCookieHeader = loginRes.headers['set-cookie'] as
      string[] | string | undefined;
    expect(setCookieHeader).toBeDefined();
    const cookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : [String(setCookieHeader)];
    const sessionCookie = cookies.find((c) =>
      c.startsWith(`${SESSION_COOKIE_NAME}=`),
    );
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/HttpOnly/i);

    const body = loginRes.body as {
      user: { username: string; peran: string; password_hash?: string };
    };
    expect(body.user.username).toBe('operator');
    expect(body.user.peran).toBe('OPERATOR');
    expect(body.user.password_hash).toBeUndefined();

    const meRes = await agent.get('/auth/me').expect(200);
    const meBody = meRes.body as { user: { username: string; peran: string } };
    expect(meBody.user.username).toBe('operator');
    expect(meBody.user.peran).toBe('OPERATOR');

    await agent.post('/auth/logout').expect(200);

    await agent.get('/auth/me').expect(401);
  });
});
