import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureSessionAndPassport } from './../src/auth/session.config';
import { DemoStore } from './../src/common/demo-store';

describe('Hak akses outflows dan reports (e2e)', () => {
  let app: INestApplication<App>;
  const keluar = { tanggal: '2026-11-23', kode_batch: 'CKJ-261101-01', jumlah: 1, tujuan: 'sampel' };

  beforeAll(async () => {
    process.env.USE_DEMO_DATA = 'true';
    process.env.SESSION_SECRET = 'test-session-secret';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureSessionAndPassport(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(username: string) {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/login').send({ username, password: `${username}123` }).expect(200);
    return agent;
  }

  it('tanpa login ditolak 401', async () => {
    const server = app.getHttpServer();
    await request(server).get('/outflows').expect(401);
    await request(server).get('/outflows/batches').expect(401);
    await request(server).post('/outflows').send(keluar).expect(401);
    await request(server).get('/reports/stok-expired').expect(401);
    await request(server).get('/reports/jejak/CKJ-261101-01').expect(401);
  });

  it('operator boleh mencatat keluar, tidak boleh laporan, boleh jejak', async () => {
    const agent = await login('operator');
    const res = await agent.post('/outflows').send(keluar).expect(201);
    const operator = app.get(DemoStore, { strict: false }).pengguna.find((u) => u.username === 'operator');
    expect(res.body.dicatat_oleh).toBe(operator?.id);
    await agent.get('/reports/stok-expired').expect(403);
    await agent.get('/reports/jejak/CKJ-261101-01').expect(200);
  });

  it('pembina boleh laporan, tidak boleh mencatat keluar', async () => {
    const agent = await login('pembina');
    await agent.get('/reports/stok-expired').expect(200);
    await agent.post('/outflows').send(keluar).expect(403);
  });
});
