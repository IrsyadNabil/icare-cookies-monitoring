import { calculateDaysRemaining } from './stock-rules';

export type FefoExpiryStatus = 'aman' | 'mendekati' | 'kedaluwarsa' | 'tidak_ada';

export interface FefoOrderKey {
  timeMs: number;
  logId: number;
}

export interface FefoMasukInput {
  id: number;
  tanggal: string;
  jumlah: number;
  sumber?: string;
  no_lot?: string | null;
  tgl_sangrai?: string | null;
  tgl_kedaluwarsa?: string | null;
  orderKey?: FefoOrderKey;
}

export interface FefoPemakaianInput {
  id: number;
  tanggal: string;
  id_bahan_masuk?: number | null;
  jumlah_terpakai: number;
  jumlah_rusak: number;
}

export interface FefoPenyesuaianInput {
  id: number;
  tanggal: string;
  selisih: number;
  alasan: string;
  orderKey?: FefoOrderKey;
}

export interface FefoLotResult {
  id_masuk: number;
  tanggal_masuk: string;
  sumber: string;
  no_lot: string | null;
  tgl_sangrai: string | null;
  tgl_kedaluwarsa: string | null;
  jumlah_awal: number;
  perkiraan_sisa: number;
  sisa_hari: number | null;
  expiry_status: FefoExpiryStatus;
}

export interface FefoLogEntry {
  id: number;
  waktu: Date | string;
  aksi: string;
  data_baru: unknown;
}

interface FallbackEntry {
  kode_item: string;
  selisih: number;
  alasan: string;
  orderKey: FefoOrderKey;
  used: boolean;
}

const EXPIRY_DISPOSAL_RE = /kedaluwarsa|expired|musnah|buang/i;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getExpiryStatus(
  expiryDate: string | null | undefined,
  warningDays: number,
  referenceDate: string,
): { status: FefoExpiryStatus; daysRemaining: number | null } {
  if (!expiryDate) {
    return { status: 'tidak_ada', daysRemaining: null };
  }
  const daysRemaining = calculateDaysRemaining(expiryDate, referenceDate);
  if (daysRemaining <= 0) {
    return { status: 'kedaluwarsa', daysRemaining };
  }
  if (daysRemaining <= warningDays) {
    return { status: 'mendekati', daysRemaining };
  }
  return { status: 'aman', daysRemaining };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function extractBahanLogOrder(logs: FefoLogEntry[]): {
  masukOrder: Map<number, FefoOrderKey>;
  penyesuaianOrder: Map<number, FefoOrderKey>;
  getPenyesuaianOrder: (item: {
    id: number;
    kode_item: string;
    selisih: number;
    alasan: string;
  }) => FefoOrderKey | undefined;
} {
  const masukOrder = new Map<number, FefoOrderKey>();
  const penyesuaianOrder = new Map<number, FefoOrderKey>();
  const fallbackEntries: FallbackEntry[] = [];

  const sortedLogs = [...logs].sort((a, b) => {
    const timeA = new Date(a.waktu).getTime();
    const timeB = new Date(b.waktu).getTime();
    if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return a.id - b.id;
  });

  for (const log of sortedLogs) {
    const waktuMs = new Date(log.waktu).getTime();
    const orderKey: FefoOrderKey = {
      timeMs: Number.isFinite(waktuMs) ? waktuMs : 0,
      logId: log.id,
    };
    const data = asRecord(log.data_baru);
    if (!data) continue;

    if (log.aksi === 'CATAT_BAHAN_MASUK') {
      const id = Number(data.id);
      if (Number.isInteger(id) && id > 0) {
        masukOrder.set(id, orderKey);
      }
      continue;
    }

    if (log.aksi === 'PENYESUAIAN_STOK') {
      const id = Number(data.id);
      if (Number.isInteger(id) && id > 0) {
        penyesuaianOrder.set(id, orderKey);
      } else if (typeof data.kode_item === 'string') {
        const selisih = Number(data.selisih);
        const alasan = typeof data.alasan === 'string' ? data.alasan : '';
        if (Number.isFinite(selisih)) {
          fallbackEntries.push({
            kode_item: data.kode_item,
            selisih: round2(selisih),
            alasan,
            orderKey,
            used: false,
          });
        }
      }
    }
  }

  const getPenyesuaianOrder = (item: {
    id: number;
    kode_item: string;
    selisih: number;
    alasan: string;
  }): FefoOrderKey | undefined => {
    const direct = penyesuaianOrder.get(item.id);
    if (direct !== undefined) return direct;
    const rounded = round2(item.selisih);
    const match = fallbackEntries.find(
      (entry) =>
        !entry.used &&
        entry.kode_item === item.kode_item &&
        entry.selisih === rounded &&
        entry.alasan === item.alasan,
    );
    if (match) {
      match.used = true;
      return match.orderKey;
    }
    return undefined;
  };

  return { masukOrder, penyesuaianOrder, getPenyesuaianOrder };
}

type ReplayEvent =
  | {
      type: 'masuk';
      tanggal: string;
      orderKey?: FefoOrderKey;
      id: number;
      lot: FefoMasukInput;
    }
  | {
      type: 'pemakaian';
      tanggal: string;
      orderKey?: FefoOrderKey;
      id: number;
      pemakaian: FefoPemakaianInput;
    }
  | {
      type: 'penyesuaian';
      tanggal: string;
      orderKey?: FefoOrderKey;
      id: number;
      penyesuaian: FefoPenyesuaianInput;
    };

const TYPE_RANK: Record<ReplayEvent['type'], number> = {
  masuk: 0,
  pemakaian: 1,
  penyesuaian: 2,
};

interface ActiveLot {
  input: FefoMasukInput;
  sisa: number;
}

function isLotExpiredOn(lot: ActiveLot, onDate: string): boolean {
  return Boolean(
    lot.input.tgl_kedaluwarsa && lot.input.tgl_kedaluwarsa <= onDate,
  );
}

function compareLotsFefo(a: ActiveLot, b: ActiveLot): number {
  const expA = a.input.tgl_kedaluwarsa ?? '9999-12-31';
  const expB = b.input.tgl_kedaluwarsa ?? '9999-12-31';
  if (expA !== expB) return expA.localeCompare(expB);
  if (a.input.tanggal !== b.input.tanggal) {
    return a.input.tanggal.localeCompare(b.input.tanggal);
  }
  return a.input.id - b.input.id;
}

function deductFromLots(lots: ActiveLot[], amount: number): number {
  let remaining = round2(amount);
  for (const lot of lots) {
    if (remaining <= 0) break;
    if (lot.sisa <= 0) continue;
    const take = Math.min(lot.sisa, remaining);
    lot.sisa = round2(lot.sisa - take);
    remaining = round2(remaining - take);
  }
  return remaining;
}

export function allocateFefoLots(params: {
  masukList: FefoMasukInput[];
  pemakaianList?: FefoPemakaianInput[];
  penyesuaianList?: FefoPenyesuaianInput[];
  warningDays?: number;
  referenceDate: string;
}): FefoLotResult[] {
  const {
    masukList,
    pemakaianList = [],
    penyesuaianList = [],
    warningDays = 10,
    referenceDate,
  } = params;

  const events: ReplayEvent[] = [
    ...masukList.map((lot) => ({
      type: 'masuk' as const,
      tanggal: lot.tanggal,
      orderKey: lot.orderKey,
      id: lot.id,
      lot,
    })),
    ...pemakaianList.map((pemakaian) => ({
      type: 'pemakaian' as const,
      tanggal: pemakaian.tanggal,
      orderKey: undefined,
      id: pemakaian.id,
      pemakaian,
    })),
    ...penyesuaianList.map((penyesuaian) => ({
      type: 'penyesuaian' as const,
      tanggal: penyesuaian.tanggal,
      orderKey: penyesuaian.orderKey,
      id: penyesuaian.id,
      penyesuaian,
    })),
  ];

  events.sort((a, b) => {
    const timeA = a.orderKey
      ? a.orderKey.timeMs
      : Date.parse(`${a.tanggal}T00:00:00Z`) || 0;
    const timeB = b.orderKey
      ? b.orderKey.timeMs
      : Date.parse(`${b.tanggal}T00:00:00Z`) || 0;
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    const logIdA = a.orderKey?.logId ?? 0;
    const logIdB = b.orderKey?.logId ?? 0;
    if (logIdA > 0 && logIdB > 0 && logIdA !== logIdB) {
      return logIdA - logIdB;
    }
    if (a.tanggal !== b.tanggal) {
      return a.tanggal.localeCompare(b.tanggal);
    }
    if (TYPE_RANK[a.type] !== TYPE_RANK[b.type]) {
      return TYPE_RANK[a.type] - TYPE_RANK[b.type];
    }
    return a.id - b.id;
  });

  const activeLots: ActiveLot[] = [];
  let pendingDebt = 0;
  let unallocatedUsable = 0;

  for (const event of events) {
    if (event.type === 'masuk') {
      const lot: ActiveLot = {
        input: event.lot,
        sisa: round2(Math.max(0, event.lot.jumlah)),
      };
      if (pendingDebt > 0 && lot.sisa > 0) {
        const paid = Math.min(lot.sisa, pendingDebt);
        lot.sisa = round2(lot.sisa - paid);
        pendingDebt = round2(pendingDebt - paid);
      }
      activeLots.push(lot);
      continue;
    }

    if (event.type === 'pemakaian') {
      let qty = round2(
        Math.max(0, event.pemakaian.jumlah_terpakai) +
          Math.max(0, event.pemakaian.jumlah_rusak),
      );
      if (qty <= 0) continue;

      if (event.pemakaian.id_bahan_masuk != null) {
        const target = activeLots.find(
          (l) => l.input.id === event.pemakaian.id_bahan_masuk && l.sisa > 0,
        );
        if (target) {
          const take = Math.min(target.sisa, qty);
          target.sisa = round2(target.sisa - take);
          qty = round2(qty - take);
        }
      }

      if (qty > 0) {
        const validLots = activeLots
          .filter(
            (l) =>
              l.sisa > 0 &&
              (!l.input.tgl_kedaluwarsa ||
                l.input.tgl_kedaluwarsa > event.tanggal),
          )
          .sort(compareLotsFefo);
        qty = deductFromLots(validLots, qty);
      }

      if (qty > 0 && unallocatedUsable > 0) {
        const take = Math.min(unallocatedUsable, qty);
        unallocatedUsable = round2(unallocatedUsable - take);
        qty = round2(qty - take);
      }

      if (qty > 0) {
        const expiredLots = activeLots
          .filter((l) => l.sisa > 0 && isLotExpiredOn(l, event.tanggal))
          .sort(compareLotsFefo);
        qty = deductFromLots(expiredLots, qty);
      }

      if (qty > 0) {
        pendingDebt = round2(pendingDebt + qty);
      }
      continue;
    }

    const { selisih, alasan } = event.penyesuaian;
    if (selisih > 0) {
      let add = round2(selisih);
      if (pendingDebt > 0) {
        const paid = Math.min(add, pendingDebt);
        add = round2(add - paid);
        pendingDebt = round2(pendingDebt - paid);
      }
      if (add > 0) {
        const targetLot =
          [...activeLots]
            .reverse()
            .find((l) => l.sisa > 0 && !isLotExpiredOn(l, event.tanggal)) ??
          [...activeLots]
            .reverse()
            .find(
              (l) =>
                !isLotExpiredOn(l, event.tanggal) &&
                !isLotExpiredOn(l, referenceDate),
            );
        if (targetLot) {
          targetLot.sisa = round2(targetLot.sisa + add);
        } else {
          unallocatedUsable = round2(unallocatedUsable + add);
        }
      }
      continue;
    }

    if (selisih < 0) {
      let qty = round2(Math.abs(selisih));
      const isExpiryDisposal = EXPIRY_DISPOSAL_RE.test(alasan);

      if (isExpiryDisposal) {
        const expiredLots = activeLots
          .filter((l) => l.sisa > 0 && isLotExpiredOn(l, event.tanggal))
          .sort(compareLotsFefo);
        qty = deductFromLots(expiredLots, qty);

        if (qty > 0) {
          const remainingLots = activeLots
            .filter((l) => l.sisa > 0)
            .sort(compareLotsFefo);
          qty = deductFromLots(remainingLots, qty);
        }

        if (qty > 0 && unallocatedUsable > 0) {
          const take = Math.min(unallocatedUsable, qty);
          unallocatedUsable = round2(unallocatedUsable - take);
          qty = round2(qty - take);
        }
      } else {
        const validLots = activeLots
          .filter((l) => l.sisa > 0 && !isLotExpiredOn(l, event.tanggal))
          .sort(compareLotsFefo);
        qty = deductFromLots(validLots, qty);

        if (qty > 0 && unallocatedUsable > 0) {
          const take = Math.min(unallocatedUsable, qty);
          unallocatedUsable = round2(unallocatedUsable - take);
          qty = round2(qty - take);
        }

        if (qty > 0) {
          const remainingLots = activeLots
            .filter((l) => l.sisa > 0)
            .sort(compareLotsFefo);
          qty = deductFromLots(remainingLots, qty);
        }
      }

      if (qty > 0) {
        pendingDebt = round2(pendingDebt + qty);
      }
    }
  }

  return activeLots.sort(compareLotsFefo).map((lot) => {
    const expInfo = getExpiryStatus(
      lot.input.tgl_kedaluwarsa,
      warningDays,
      referenceDate,
    );
    return {
      id_masuk: lot.input.id,
      tanggal_masuk: lot.input.tanggal,
      sumber: lot.input.sumber ?? '',
      no_lot: lot.input.no_lot ?? null,
      tgl_sangrai: lot.input.tgl_sangrai ?? null,
      tgl_kedaluwarsa: lot.input.tgl_kedaluwarsa ?? null,
      jumlah_awal: round2(lot.input.jumlah),
      perkiraan_sisa: round2(lot.sisa),
      sisa_hari: expInfo.daysRemaining,
      expiry_status: expInfo.status,
    };
  });
}
