import type { BatchStatus, StockStatus } from '@/lib/api';

type StatusValue = StockStatus | BatchStatus | 'Mendekati kedaluwarsa';

const STATUS_META: Record<
  StatusValue,
  { label: string; badge: string; dot: string }
> = {
  Aman: {
    label: 'Aman',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  'Stok menipis': {
    label: 'Stok menipis',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  'Mendekati expired': {
    label: 'Mendekati expired',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  'Mendekati kedaluwarsa': {
    label: 'Mendekati kedaluwarsa',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  Expired: {
    label: 'Expired',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-600',
  },
  Habis: {
    label: 'Habis',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    dot: 'bg-zinc-500',
  },
};

export function StatusBadge({ status }: { status: StatusValue }) {
  const meta = STATUS_META[status] ?? {
    label: String(status),
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    dot: 'bg-zinc-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium whitespace-nowrap ${meta.badge}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}
