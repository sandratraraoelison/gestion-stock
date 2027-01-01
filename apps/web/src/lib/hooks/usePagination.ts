'use client';

import { useEffect, useMemo, useState } from 'react';

export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

interface PaginationOptions {
  pageSize?: number;
  /** Changement de filtre/recherche : revient à la première page. */
  resetKey?: string | number;
}

/**
 * Pagination côté client : ne garde que la tranche visible d'une grande liste.
 * Le tri et le filtrage restent faits par l'appelant.
 */
export function usePagination<T>(items: T[], options: PaginationOptions = {}) {
  const { pageSize: initialPageSize = DEFAULT_PAGE_SIZE, resetKey } = options;
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(1);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const safePage = Math.min(page, totalPages);

  const pageItems = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize],
  );

  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(total, safePage * pageSize);

  function goTo(next: number) {
    setPage(Math.min(Math.max(1, next), totalPages));
  }

  return { page: safePage, setPage: goTo, pageSize, setPageSize, total, totalPages, pageItems, from, to };
}
