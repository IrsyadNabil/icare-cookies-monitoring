import type { BatchStatus, StockStatus } from '@/lib/api';

type StatusValue = StockStatus | BatchStatus | 'Mendekati kedaluwarsa';

const STATUS_META: Record<
  StatusValue,
  { label: string; className: string }
> = {
  Aman: {
    label: 'Aman',
    className: 'text-[#1D1D1F]',
  },
  'Stok menipis': {
    label: 'Stok menipis',
    className: 'text-[#92400E] font-semibold',
  },
  'Mendekati expired': {
    label: 'Mendekati kedaluwarsa',
    className: 'text-[#92400E] font-semibold',
  },
  'Mendekati kedaluwarsa': {
    label: 'Mendekati kedaluwarsa',
    className: 'text-[#92400E] font-semibold',
  },
  Expired: {
    label: 'Kedaluwarsa',
    className: 'text-[#B91C1C] font-semibold',
  },
  Habis: {
    label: 'Habis',
    className: 'text-[#6E6E73]',
  },
};

export function StatusBadge({ status }: { status: StatusValue }) {
  const meta = STATUS_META[status];
  return (
    <span className={`text-[14px] leading-5 whitespace-nowrap ${meta.className}`}>
      {meta.label}
    </span>
  );
}
