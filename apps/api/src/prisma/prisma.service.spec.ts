import { PrismaService } from './prisma.service';

describe('PrismaService mode demo', () => {
  const asli = { ...process.env };
  afterEach(() => {
    process.env = { ...asli };
  });

  it('menolak mode demo di production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.USE_DEMO_DATA = 'true';
    process.env.DATABASE_URL = '';
    await expect(new PrismaService().onModuleInit()).rejects.toThrow(
      'production',
    );
  });

  it('tidak diam-diam memakai mode demo saat DATABASE_URL kosong', async () => {
    process.env.USE_DEMO_DATA = '';
    process.env.DATABASE_URL = '';
    const service = new PrismaService();
    delete process.env.USE_DEMO_DATA;
    delete process.env.DATABASE_URL;
    await expect(service.onModuleInit()).rejects.toThrow('DATABASE_URL');
  });
});
