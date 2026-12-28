'use client';

import { ChevronsDown, ChevronsUp } from 'lucide-react';

interface ShowMoreControlProps {
  shownCount: number;
  totalCount: number;
  pageSize?: number;
  itemLabel?: string;
  onShowMore: () => void;
  onShowLess: () => void;
  bordered?: boolean;
}

export function ShowMoreControl({
  shownCount,
  totalCount,
  pageSize = 10,
  itemLabel = 'data',
  onShowMore,
  onShowLess,
  bordered = true,
}: ShowMoreControlProps) {
  if (totalCount <= pageSize) return null;

  const hasMore = shownCount < totalCount;

  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 px-4 py-4 ${
        bordered ? 'border-t border-zinc-200/80' : ''
      }`}
    >
      <p className="text-sm text-zinc-500">
        Menampilkan {shownCount} dari {totalCount} {itemLabel}
      </p>
      {hasMore ? (
        <button
          type="button"
          onClick={onShowMore}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-800 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
        >
          <span>Tampilkan lebih banyak</span>
          <ChevronsDown className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onShowLess}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
        >
          <span>Tampilkan lebih sedikit</span>
          <ChevronsUp className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
