'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { PAGE_SIZE_OPTIONS } from '@/lib/hooks/usePagination';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  from: number;
  to: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

type PageItem = number | 'ellipsis-start' | 'ellipsis-end';

function buildPages(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages: PageItem[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);
  if (start > 2) pages.push('ellipsis-start');
  for (let item = start; item <= end; item += 1) pages.push(item);
  if (end < totalPages - 1) pages.push('ellipsis-end');
  pages.push(totalPages);
  return pages;
}

/** Choix du nombre d'éléments affichés, placé en haut de la liste. */
export function PageSizeSelect({
  value,
  onChange,
  total,
  className = '',
}: {
  value: number;
  onChange: (size: number) => void;
  /** Nombre total d'éléments : le sélecteur est masqué quand tout tient sur une page. */
  total?: number;
  className?: string;
}) {
  const t = useT();
  if (total !== undefined && total <= PAGE_SIZE_OPTIONS[0]) return null;
  return (
    <label className={`inline-flex items-center gap-1.5 text-xs text-slate-500 ${className}`}>
      <span>{t('Par page')}</span>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        aria-label={t('Nombre par page')}
      >
        {PAGE_SIZE_OPTIONS.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Pagination({ page, total, from, to, totalPages, onPageChange }: PaginationProps) {
  const t = useT();
  if (total === 0 || totalPages <= 1) return null;

  const pages = buildPages(page, totalPages);
  const baseButton =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <nav
      aria-label={t('Pagination')}
      className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span>{t('Affichage de {from} à {to} sur {total}', { from, to, total })}</span>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label={t('Page précédente')}
            className={`${baseButton} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {pages.map((item) =>
            typeof item === 'number' ? (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === page ? 'page' : undefined}
                aria-label={t('Page {n}', { n: item })}
                className={`${baseButton} ${
                  item === page
                    ? 'bg-brand-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item}
              </button>
            ) : (
              <span key={item} className="px-1 text-xs text-slate-400" aria-hidden>
                …
              </span>
            ),
          )}
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label={t('Page suivante')}
            className={`${baseButton} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </nav>
  );
}
