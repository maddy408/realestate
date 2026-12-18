import { useMemo } from 'react';
import { useT } from '../support/i18n';

export function usePagination(items, page, pageSize) {
  return useMemo(() => {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
      pageItems: items.slice(start, start + pageSize),
      total,
      totalPages,
      currentPage: safePage,
      startIndex: total === 0 ? 0 : start + 1,
      endIndex: Math.min(start + pageSize, total),
    };
  }, [items, page, pageSize]);
}

export default function Pagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizes = [10, 25, 50],
}) {
  const t = useT();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#EDE9FE] bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] px-4 py-2 text-xs text-[#64748B]">
      <div className="flex flex-wrap items-center gap-2">
        <span>
          {t('showing')} <strong className="text-[#1E1B4B]">{start}&ndash;{end}</strong> {t('of')}{' '}
          <strong className="text-[#1E1B4B]">{total}</strong>
        </span>
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="rounded-md border border-[#EDE9FE] bg-white px-1.5 py-0.5 text-xs text-[#1E1B4B]"
          >
            {pageSizes.map((s) => (
              <option key={s} value={s}>
                {s} / {t('page')}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          className="rounded-md border border-[#EDE9FE] bg-white px-2 py-1 font-medium text-[#1E1B4B] hover:bg-[#EDE9FE] disabled:opacity-40"
        >
          {t('first')}
        </button>
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="rounded-md border border-[#EDE9FE] bg-white px-2 py-1 font-medium text-[#1E1B4B] hover:bg-[#EDE9FE] disabled:opacity-40"
        >
          {t('prev')}
        </button>
        <span className="px-2 font-medium text-[#1E1B4B]">
          {t('page')} {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="rounded-md border border-[#EDE9FE] bg-white px-2 py-1 font-medium text-[#1E1B4B] hover:bg-[#EDE9FE] disabled:opacity-40"
        >
          {t('next')}
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(totalPages)}
          className="rounded-md border border-[#EDE9FE] bg-white px-2 py-1 font-medium text-[#1E1B4B] hover:bg-[#EDE9FE] disabled:opacity-40"
        >
          {t('last')}
        </button>
      </div>
    </div>
  );
}
