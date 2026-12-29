import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import {
  configureSessionAndPassport,
  SESSION_COOKIE_NAME,
} from './../src/auth/session.config';

describe('Auth & RBAC (e2e)', () => {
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

  it('endpoint terproteksi tanpa cookie mengembalikan 401', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
    await request(app.getHttpServer()).get('/dashboard').expect(401);
    await request(app.getHttpServer()).get('/reports/stok-expired').expect(401);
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

  it('PEMBINA boleh lihat dashboard & laporan tetapi ditolak 403 saat mengubah data', async () => {
    const agent = request.agent(app.getHttpServer());

    await agent
      .post('/auth/login')
      .send({ username: 'pembina', password: 'pembina123' })
      .expect(200);

    await agent.get('/dashboard').expect(200);
    await agent.get('/reports/stok-expired').expect(200);

    // Masterplan: Pembina mencoba mengubah data -> Ditolak server (403)
    await agent.post('/batches').send({}).expect(403);
    await agent.post('/outflows').send({}).expect(403);
    await agent.post('/perlengkapan/masuk').send({}).expect(403);
    await agent.post('/products').send({}).expect(403);
  });

  it('OPERATOR ditolak 403 saat membuka laporan, ubah master produk, atau penyesuaian stok', async () => {
    const agent = request.agent(app.getHttpServer());

    await agent
      .post('/auth/login')
      .send({ username: 'operator', password: 'operator123' })
      .expect(200);

    await agent.get('/dashboard').expect(200);
    await agent.get('/reports/stok-expired').expect(403);
    await agent.post('/products').send({}).expect(403);
    await agent.post('/perlengkapan/penyesuaian').send({}).expect(403);
  });

  it('PENGURUS boleh lihat laporan tetapi ditolak 403 saat mengubah master produk', async () => {
    const agent = request.agent(app.getHttpServer());

    await agent
      .post('/auth/login')
      .send({ username: 'pengurus', password: 'pengurus123' })
      .expect(200);

    await agent.get('/reports/stok-expired').expect(200);
    await agent.post('/products').send({}).expect(403);
    await agent.get('/users').expect(403);
  });

  it('Kelola Akun (/users) hanya bisa diakses ADMIN dan mendukung tambah, edit, soft delete + log', async () => {
    const adminAgent = request.agent(app.getHttpServer());

    await adminAgent
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin123' })
      .expect(200);

    const createRes = await adminAgent
      .post('/users')
      .send({
        nama: 'Rina Operator',
        username: 'rina.op',
        password: 'password123',
        peran: 'OPERATOR',
      })
      .expect(201);

    const created = createRes.body as {
      id: number;
      nama: string;
      username: string;
      peran: string;
    };
    expect(created.username).toBe('rina.op');
    expect(created.peran).toBe('OPERATOR');

    // Akun baru langsung bisa login di mode demo (termasuk huruf kapital pada username)
    // Ini memastikan AuthModule dan UsersModule berbagi satu instance DemoStore
    const rinaAgent = request.agent(app.getHttpServer());
    const rinaLogin = await rinaAgent
      .post('/auth/login')
      .send({ username: 'Rina.Op', password: 'password123' })
      .expect(200);
    expect((rinaLogin.body as { user: { username: string } }).user.username).toBe(
      'rina.op',
    );

    // Edit akun dengan password hanya spasi harus ditolak 400
    await adminAgent
      .patch(`/users/${created.id}`)
      .send({ nama: 'Rina Pengurus', password: '      ' })
      .expect(400);

    const updateRes = await adminAgent
      .patch(`/users/${created.id}`)
      .send({ nama: 'Rina Pengurus', peran: 'PENGURUS' })
      .expect(200);
    expect((updateRes.body as { peran: string }).peran).toBe('PENGURUS');

    await adminAgent.delete(`/users/${created.id}`).expect(200);

    // Akun yang sudah di-soft-delete tidak bisa login lagi
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'rina.op', password: 'password123' })
      .expect(401);

    const logsRes = await adminAgent.get('/users/logs').expect(200);
    const logs = logsRes.body as Array<{ aksi: string }>;
    const actions = logs.map((l) => l.aksi);
    expect(actions).toContain('TAMBAH_PENGGUNA');
    expect(actions).toContain('UBAH_PENGGUNA');
    expect(actions).toContain('HAPUS_PENGGUNA');
  });
});
