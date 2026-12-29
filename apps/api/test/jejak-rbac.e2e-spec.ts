import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureSessionAndPassport } from './../src/auth/session.config';
import { DemoStore } from './../src/common/demo-store';

describe('Hak akses jejak batch (e2e)', () => {
  let app: INestApplication<App>;
  const URL = '/reports/jejak/CKJ-261101-01';

  beforeAll(async () => {
    process.env.USE_DEMO_DATA = 'true';
    process.env.SESSION_SECRET = 'test-session-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureSessionAndPassport(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(username: string) {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/login')
      .send({ username, password: `${username}123` })
      .expect(200);
    return agent;
  }

  it('tanpa login: 401, juga untuk kode tidak valid', async () => {
    await request(app.getHttpServer()).get(URL).expect(401);
    await request(app.getHttpServer()).get('/reports/jejak/xxx').expect(401);
  });

  it.each(['admin', 'pengurus', 'pembina'])(
    '%s: 200, 404, dan 400',
    async (username) => {
      const agent = await login(username);
      await agent.get(URL).expect(200);
      await agent.get('/reports/jejak/CKJ-000000-01').expect(404);
      await agent.get('/reports/jejak/xxx').expect(400);
    },
  );

  it('operator: 403 walau memalsukan peran, dan lewat jalur laporan', async () => {
    const agent = await login('operator');
    await agent.get(URL).expect(403);
    await agent.get('/reports/jejak/xxx').expect(403);
    await agent.get(`${URL}?peran=ADMIN`).set('X-Peran', 'ADMIN').expect(403);
    await agent
      .get('/reports/ketertelusuran?kode_batch=CKJ-261101-01')
      .expect(403);
  });

  it('perubahan peran berlaku pada sesi yang sedang aktif', async () => {
    const agent = await login('pengurus');
    const user = app
      .get(DemoStore, { strict: false })
      .pengguna.find((u) => u.username === 'pengurus')!;
    await agent.get(URL).expect(200);
    user.peran = 'OPERATOR';
    await agent.get(URL).expect(403);
    user.peran = 'PENGURUS';
  });

  it('response tidak memuat data akun atau sesi', async () => {
    const agent = await login('admin');
    const res = await agent.get(URL).expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(
      /password|username|session|dicatat_oleh|icare\.sid/i,
    );
  });
});
