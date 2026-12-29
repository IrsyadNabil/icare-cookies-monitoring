import { Logger, OnApplicationShutdown, Provider } from '@nestjs/common';
import { createClient } from 'redis';

const STARTUP_RETRIES = 5;

export type SessionRedisClient = ReturnType<typeof createClient>;

/**
 * Redis wajib. MemoryStore hanya dipakai bila mode demo diminta eksplisit,
 * bukan production, dan REDIS_URL kosong.
 */
export function resolveRedisUrl(env: NodeJS.ProcessEnv): string | null {
  const url = env.REDIS_URL?.trim();
  if (url) return url;
  if (env.NODE_ENV !== 'production' && env.USE_DEMO_DATA === 'true') {
    return null;
  }
  throw new Error(
    'REDIS_URL belum diatur. Redis wajib untuk menyimpan sesi login.',
  );
}

export async function connectSessionRedis(
  url: string,
): Promise<SessionRedisClient> {
  const logger = new Logger('SessionRedis');
  let connected = false;
  const client = createClient({
    url,
    // Saat koneksi putus, perintah langsung gagal (503), tidak diantrekan
    disableOfflineQueue: true,
    // Ping + batas waktu socket supaya Redis yang macet tidak menggantung request
    pingInterval: 1000,
    socket: {
      connectTimeout: 5000,
      socketTimeout: 5000,
      reconnectStrategy: (retries) => {
        if (connected) return Math.min(retries * 200, 3000);
        // Saat startup: tunggu sebentar, lalu gagalkan proses
        return retries < STARTUP_RETRIES ? 500 : false;
      },
    },
  });
  client.on('error', (error: Error) =>
    logger.error(`Koneksi Redis bermasalah: ${error.message}`),
  );
  await client.connect();
  connected = true;
  logger.log('Sesi disimpan di Redis.');
  return client;
}

export class SessionRedis implements OnApplicationShutdown {
  constructor(readonly client: SessionRedisClient | null) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.client?.isReady) await this.client.close();
    else if (this.client?.isOpen) this.client.destroy();
  }
}

export const sessionRedisProvider: Provider = {
  provide: SessionRedis,
  useFactory: async () => {
    const url = resolveRedisUrl(process.env);
    if (!url) {
      new Logger('SessionRedis').warn(
        'Mode demo tanpa REDIS_URL: sesi hanya di memori dan hilang saat restart.',
      );
      return new SessionRedis(null);
    }
    return new SessionRedis(await connectSessionRedis(url));
  },
};
