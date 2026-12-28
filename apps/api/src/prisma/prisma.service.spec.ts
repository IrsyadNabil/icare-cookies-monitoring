import { PrismaService } from './prisma.service';

describe('PrismaService mode demo', () => {
  const asli = { ...process.env };
  afterEach(() => {
    process.env = { ...asli };
  });

  it('menolak mode demo di production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.USE_DEMO_DATA = 'true';
    await expect(new PrismaService().onModuleInit()).rejects.toThrow(
      'production',
    );
  });

  it('tidak diam-diam memakai mode demo saat DATABASE_URL kosong', async () => {
    delete process.env.USE_DEMO_DATA;
    delete process.env.DATABASE_URL;
    await expect(new PrismaService().onModuleInit()).rejects.toThrow(
      'DATABASE_URL',
    );
  });
});
