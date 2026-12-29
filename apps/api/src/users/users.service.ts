import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  createUserSchema,
  updateUserSchema,
  type ManagedUser,
  type PeranType,
  type UserActivityLog,
} from '@cookies/shared';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth/services/auth.service';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';

const USER_LOG_ACTIONS = [
  'TAMBAH_PENGGUNA',
  'UBAH_PENGGUNA',
  'HAPUS_PENGGUNA',
] as const;

interface ListUsersQuery {
  search?: string;
  peran?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoStore,
  ) {}

  private sanitize(user: {
    id: number;
    nama: string;
    username: string;
    peran: PeranType;
    status_aktif: boolean;
  }): ManagedUser {
    return {
      id: user.id,
      nama: user.nama,
      username: user.username,
      peran: user.peran,
      status_aktif: user.status_aktif,
    };
  }

  private recordDemoLog(
    pengguna: number,
    aksi: (typeof USER_LOG_ACTIONS)[number],
    dataLama: Record<string, unknown> | null,
    dataBaru: Record<string, unknown> | null,
  ) {
    this.demo.logAktivitas.unshift({
      id: this.demo.nextLogId++,
      waktu: new Date().toISOString(),
      pengguna,
      aksi,
      data_lama: dataLama,
      data_baru: dataBaru,
    });
  }

  async findAll(query?: ListUsersQuery): Promise<ManagedUser[]> {
    const search = query?.search?.trim().toLowerCase() ?? '';
    const peranFilter = query?.peran?.trim().toUpperCase() ?? '';

    const list: ManagedUser[] = this.prisma.useDemoMode
      ? this.demo.pengguna
          .filter((u) => !u.deleted_at)
          .sort((a, b) => a.id - b.id)
          .map((u) => this.sanitize(u))
      : (
          await this.prisma.pengguna.findMany({
            where: { deleted_at: null },
            orderBy: { id: 'asc' },
          })
        ).map((u) => this.sanitize(u));

    return list.filter((u) => {
      if (peranFilter && peranFilter !== 'SEMUA' && u.peran !== peranFilter) {
        return false;
      }
      if (search) {
        return (
          u.nama.toLowerCase().includes(search) ||
          u.username.toLowerCase().includes(search)
        );
      }
      return true;
    });
  }

  async create(rawBody: unknown, adminId: number): Promise<ManagedUser> {
    const parsed = createUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? 'Data akun tidak valid.';
      throw new BadRequestException({
        message: firstError,
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input = parsed.data;
    const passwordHash = await bcrypt.hash(
      input.password,
      AuthService.BCRYPT_SALT_ROUNDS,
    );

    if (this.prisma.useDemoMode) {
      const duplicate = this.demo.pengguna.find(
        (u) => u.username.toLowerCase() === input.username,
      );
      if (duplicate) {
        throw new ConflictException(
          duplicate.deleted_at
            ? `Username "${input.username}" pernah digunakan oleh akun yang sudah dihapus. Gunakan username lain.`
            : `Username "${input.username}" sudah digunakan.`,
        );
      }
      const nextId =
        this.demo.pengguna.reduce((max, u) => Math.max(max, u.id), 0) + 1;
      const created = {
        id: nextId,
        nama: input.nama,
        username: input.username,
        password_hash: passwordHash,
        peran: input.peran,
        status_aktif: input.status_aktif ?? true,
      };
      this.demo.pengguna.push(created);
      const sanitized = this.sanitize(created);
      this.recordDemoLog(adminId, 'TAMBAH_PENGGUNA', null, {
        ...sanitized,
      });
      return sanitized;
    }

    const existing = await this.prisma.pengguna.findUnique({
      where: { username: input.username },
    });
    if (existing) {
      throw new ConflictException(
        existing.deleted_at
          ? `Username "${input.username}" pernah digunakan oleh akun yang sudah dihapus. Gunakan username lain.`
          : `Username "${input.username}" sudah digunakan.`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.pengguna.create({
        data: {
          nama: input.nama,
          username: input.username,
          password_hash: passwordHash,
          peran: input.peran,
          status_aktif: input.status_aktif ?? true,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: adminId,
          aksi: 'TAMBAH_PENGGUNA',
          data_baru: {
            id: row.id,
            nama: row.nama,
            username: row.username,
            peran: row.peran,
            status_aktif: row.status_aktif,
          },
        },
      });
      return row;
    });

    return this.sanitize(created);
  }

  async update(
    id: number,
    rawBody: unknown,
    adminId: number,
  ): Promise<ManagedUser> {
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID pengguna tidak valid.');
    }

    const parsed = updateUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? 'Data pembaruan akun tidak valid.';
      throw new BadRequestException({
        message: firstError,
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input = parsed.data;
    const newPassword =
      input.password && input.password.length > 0 ? input.password : undefined;
    if (
      input.nama === undefined &&
      input.peran === undefined &&
      input.status_aktif === undefined &&
      !newPassword
    ) {
      throw new BadRequestException(
        'Minimal satu perubahan (nama, peran, status aktif, atau kata sandi) harus diisi.',
      );
    }

    const nextPasswordHash = newPassword
      ? await bcrypt.hash(newPassword, AuthService.BCRYPT_SALT_ROUNDS)
      : undefined;

    if (this.prisma.useDemoMode) {
      const target = this.demo.pengguna.find(
        (u) => u.id === id && !u.deleted_at,
      );
      if (!target) {
        throw new NotFoundException(`Akun pengguna #${id} tidak ditemukan.`);
      }

      const nextPeran = input.peran ?? target.peran;
      const nextStatus = input.status_aktif ?? target.status_aktif;

      if (id === adminId && nextPeran !== 'ADMIN') {
        throw new BadRequestException(
          'Anda tidak dapat mengubah peran akun Admin yang sedang digunakan.',
        );
      }
      if (id === adminId && !nextStatus) {
        throw new BadRequestException(
          'Anda tidak dapat menonaktifkan akun sendiri.',
        );
      }
      if (
        target.peran === 'ADMIN' &&
        target.status_aktif &&
        (nextPeran !== 'ADMIN' || !nextStatus)
      ) {
        const activeAdmins = this.demo.pengguna.filter(
          (u) => !u.deleted_at && u.peran === 'ADMIN' && u.status_aktif,
        ).length;
        if (activeAdmins <= 1) {
          throw new BadRequestException(
            'Harus tersisa minimal 1 akun Admin aktif di sistem.',
          );
        }
      }

      const dataLama = { ...this.sanitize(target) };
      if (input.nama !== undefined) target.nama = input.nama;
      target.peran = nextPeran;
      target.status_aktif = nextStatus;
      if (nextPasswordHash) target.password_hash = nextPasswordHash;

      const updated = this.sanitize(target);
      this.recordDemoLog(adminId, 'UBAH_PENGGUNA', dataLama, {
        ...updated,
        ...(nextPasswordHash ? { password_diubah: true } : {}),
      });
      return updated;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.pengguna.findUnique({ where: { id } });
      if (!existing || existing.deleted_at) {
        throw new NotFoundException(`Akun pengguna #${id} tidak ditemukan.`);
      }

      const nextPeran = input.peran ?? existing.peran;
      const nextStatus = input.status_aktif ?? existing.status_aktif;

      if (id === adminId && nextPeran !== 'ADMIN') {
        throw new BadRequestException(
          'Anda tidak dapat mengubah peran akun Admin yang sedang digunakan.',
        );
      }
      if (id === adminId && !nextStatus) {
        throw new BadRequestException(
          'Anda tidak dapat menonaktifkan akun sendiri.',
        );
      }
      if (
        existing.peran === 'ADMIN' &&
        existing.status_aktif &&
        (nextPeran !== 'ADMIN' || !nextStatus)
      ) {
        const activeAdmins = await tx.pengguna.count({
          where: {
            deleted_at: null,
            peran: 'ADMIN',
            status_aktif: true,
          },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException(
            'Harus tersisa minimal 1 akun Admin aktif di sistem.',
          );
        }
      }

      const row = await tx.pengguna.update({
        where: { id },
        data: {
          nama: input.nama ?? existing.nama,
          peran: nextPeran,
          status_aktif: nextStatus,
          ...(nextPasswordHash ? { password_hash: nextPasswordHash } : {}),
        },
      });

      await tx.logAktivitas.create({
        data: {
          pengguna: adminId,
          aksi: 'UBAH_PENGGUNA',
          data_lama: {
            id: existing.id,
            nama: existing.nama,
            username: existing.username,
            peran: existing.peran,
            status_aktif: existing.status_aktif,
          },
          data_baru: {
            id: row.id,
            nama: row.nama,
            username: row.username,
            peran: row.peran,
            status_aktif: row.status_aktif,
            ...(nextPasswordHash ? { password_diubah: true } : {}),
          },
        },
      });

      return row;
    });

    return this.sanitize(updated);
  }

  async delete(id: number, adminId: number): Promise<{ id: number; deleted: true }> {
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID pengguna tidak valid.');
    }
    if (id === adminId) {
      throw new BadRequestException(
        'Anda tidak dapat menghapus akun yang sedang digunakan.',
      );
    }

    if (this.prisma.useDemoMode) {
      const target = this.demo.pengguna.find(
        (u) => u.id === id && !u.deleted_at,
      );
      if (!target) {
        throw new NotFoundException(`Akun pengguna #${id} tidak ditemukan.`);
      }
      if (target.peran === 'ADMIN' && target.status_aktif) {
        const activeAdmins = this.demo.pengguna.filter(
          (u) => !u.deleted_at && u.peran === 'ADMIN' && u.status_aktif,
        ).length;
        if (activeAdmins <= 1) {
          throw new BadRequestException(
            'Harus tersisa minimal 1 akun Admin aktif di sistem.',
          );
        }
      }
      const deletedAt = new Date().toISOString();
      const dataLama = { ...this.sanitize(target) };
      target.deleted_at = deletedAt;
      target.deleted_by = adminId;
      target.status_aktif = false;
      this.recordDemoLog(adminId, 'HAPUS_PENGGUNA', dataLama, {
        id: target.id,
        nama: target.nama,
        username: target.username,
        peran: target.peran,
        deleted_at: deletedAt,
        deleted_by: adminId,
      });
      return { id, deleted: true };
    }

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.pengguna.findUnique({ where: { id } });
      if (!existing || existing.deleted_at) {
        throw new NotFoundException(`Akun pengguna #${id} tidak ditemukan.`);
      }

      if (existing.peran === 'ADMIN' && existing.status_aktif) {
        const activeAdmins = await tx.pengguna.count({
          where: {
            deleted_at: null,
            peran: 'ADMIN',
            status_aktif: true,
          },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException(
            'Harus tersisa minimal 1 akun Admin aktif di sistem.',
          );
        }
      }

      const deletedAt = new Date();
      await tx.pengguna.update({
        where: { id },
        data: {
          deleted_at: deletedAt,
          deleted_by: adminId,
          status_aktif: false,
        },
      });

      await tx.logAktivitas.create({
        data: {
          pengguna: adminId,
          aksi: 'HAPUS_PENGGUNA',
          data_lama: {
            id: existing.id,
            nama: existing.nama,
            username: existing.username,
            peran: existing.peran,
            status_aktif: existing.status_aktif,
          },
          data_baru: {
            id: existing.id,
            nama: existing.nama,
            username: existing.username,
            peran: existing.peran,
            deleted_at: deletedAt.toISOString(),
            deleted_by: adminId,
          },
        },
      });
    });

    return { id, deleted: true };
  }

  async listLogs(): Promise<UserActivityLog[]> {
    const actions: string[] = [...USER_LOG_ACTIONS];

    if (this.prisma.useDemoMode) {
      const userMap = new Map(this.demo.pengguna.map((u) => [u.id, u]));
      return this.demo.logAktivitas
        .filter((l) => actions.includes(l.aksi))
        .map((l) => {
          const actor = userMap.get(l.pengguna);
          return {
            id: l.id,
            waktu: l.waktu,
            pengguna: l.pengguna,
            nama_pengguna: actor?.nama ?? `Pengguna #${l.pengguna}`,
            peran_pengguna: actor?.peran ?? null,
            aksi: l.aksi,
            data_lama: l.data_lama ?? null,
            data_baru: l.data_baru ?? null,
          };
        });
    }

    const rows = await this.prisma.logAktivitas.findMany({
      where: { aksi: { in: actions } },
      orderBy: { waktu: 'desc' },
      take: 100,
    });

    const actorIds = Array.from(new Set(rows.map((r) => r.pengguna)));
    const actors = actorIds.length
      ? await this.prisma.pengguna.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, nama: true, peran: true },
        })
      : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));

    return rows.map((r) => {
      const actor = actorMap.get(r.pengguna);
      return {
        id: r.id,
        waktu: r.waktu.toISOString(),
        pengguna: r.pengguna,
        nama_pengguna: actor?.nama ?? `Pengguna #${r.pengguna}`,
        peran_pengguna: actor?.peran ?? null,
        aksi: r.aksi,
        data_lama: (r.data_lama as Record<string, unknown> | null) ?? null,
        data_baru: (r.data_baru as Record<string, unknown> | null) ?? null,
      };
    });
  }
}
