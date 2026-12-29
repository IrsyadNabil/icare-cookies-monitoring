import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthUser, PeranType } from '@cookies/shared';
import * as bcrypt from 'bcryptjs';
import { DemoStore } from '../../common/demo-store';
import { PrismaService } from '../../prisma/prisma.service';

interface RawPenggunaRecord {
  id: number;
  nama: string;
  username: string;
  password_hash: string;
  peran: PeranType;
  status_aktif: boolean;
}

@Injectable()
export class AuthService {
  static readonly BCRYPT_SALT_ROUNDS = 12;

  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly demoStore: DemoStore,
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, AuthService.BCRYPT_SALT_ROUNDS);
  }

  async verifyPassword(
    plainPassword: string,
    passwordHash: string,
  ): Promise<boolean> {
    if (!passwordHash || !passwordHash.startsWith('$2')) {
      return false;
    }
    return bcrypt.compare(plainPassword, passwordHash);
  }

  private sanitizeUser(user: RawPenggunaRecord): AuthUser {
    return {
      id: user.id,
      nama: user.nama,
      username: user.username,
      peran: user.peran,
      status_aktif: user.status_aktif,
    };
  }

  async validateUser(username: string, password: string): Promise<AuthUser> {
    const cleanUsername = username.trim().toLowerCase();

    let user: RawPenggunaRecord | null = null;

    if (this.prisma.useDemoMode) {
      user =
        this.demoStore.pengguna.find(
          (item) =>
            item.username.toLowerCase() === cleanUsername && !item.deleted_at,
        ) ?? null;
    } else {
      const dbUser = await this.prisma.pengguna.findFirst({
        where: {
          username: { equals: cleanUsername, mode: 'insensitive' },
          deleted_at: null,
        },
      });
      user = dbUser
        ? {
            id: dbUser.id,
            nama: dbUser.nama,
            username: dbUser.username,
            password_hash: dbUser.password_hash,
            peran: dbUser.peran,
            status_aktif: dbUser.status_aktif,
          }
        : null;
    }

    if (!user) {
      throw new UnauthorizedException('Username atau kata sandi salah.');
    }

    if (!user.status_aktif) {
      throw new ForbiddenException(
        'Akun Anda tidak aktif. Silakan hubungi Admin.',
      );
    }

    const isMatch = await this.verifyPassword(password, user.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Username atau kata sandi salah.');
    }

    return this.sanitizeUser(user);
  }

  async findUserById(id: number): Promise<AuthUser | null> {
    if (this.prisma.useDemoMode) {
      const demoUser = this.demoStore.pengguna.find(
        (item) => item.id === id && !item.deleted_at,
      );
      if (!demoUser || !demoUser.status_aktif) {
        return null;
      }
      return this.sanitizeUser(demoUser);
    }

    const dbUser = await this.prisma.pengguna.findUnique({
      where: { id },
    });

    if (!dbUser || dbUser.deleted_at || !dbUser.status_aktif) {
      return null;
    }

    return this.sanitizeUser({
      id: dbUser.id,
      nama: dbUser.nama,
      username: dbUser.username,
      password_hash: dbUser.password_hash,
      peran: dbUser.peran,
      status_aktif: dbUser.status_aktif,
    });
  }

  async recordActivity(
    penggunaId: number,
    aksi: 'LOGIN' | 'LOGOUT',
  ): Promise<void> {
    if (this.prisma.useDemoMode) {
      this.demoStore.logAktivitas.push({
        id: this.demoStore.nextLogId++,
        waktu: new Date().toISOString(),
        pengguna: penggunaId,
        aksi,
      });
      return;
    }

    try {
      await this.prisma.logAktivitas.create({
        data: {
          pengguna: penggunaId,
          aksi,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Gagal mencatat log aktivitas ${aksi} untuk pengguna ${penggunaId}: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
    }
  }
}
