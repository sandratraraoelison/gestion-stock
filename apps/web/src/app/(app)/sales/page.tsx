'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Plus, ReceiptText, Search, SlidersHorizontal } from 'lucide-react';
import { SaleStatus } from '@gestion/shared';
import { SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { formatAr, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { LocalSale } from '@/lib/offline/overlay';
import { listSales } from '@/lib/offline/repository';

type Filter = 'all' | SaleStatus | 'unsynced';
type DateFilter = 'all' | 'today' | 'yesterday' | '7d' | 'month';

const DATE_FILTERS: { value: DateFilter; label: string }[] = [
  { value: 'all', label: 'Toutes les dates' },
  { value: 'today', label: 'Aujourd’hui' },
  { value: 'yesterday', label: 'Hier' },
  { value: '7d', label: '7 derniers jours' },
  { value: 'month', label: 'Ce mois' },
];

function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function inDateFilter(createdAt: string, filter: DateFilter, now: Date): boolean {
  if (filter === 'all') return true;
  const date = new Date(createdAt);
  if (filter === 'today') return dayKey(date) === dayKey(now);
  if (filter === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return dayKey(date) === dayKey(yesterday);
  }
  if (filter === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return date.getTime() >= start.getTime();
  }
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'PAID', label: 'Payées' },
  { value: 'PARTIAL', label: 'Partielles' },
  { value: 'CREDIT', label: 'Crédit' },
  { value: 'CANCELLED', label: 'Annulée' },
  { value: 'unsynced', label: 'À synchroniser' },
];

export default function SalesPage() {
  const t = useT();
  const { data: sales, loading } = useLiveQuery<LocalSale[]>(() => listSales());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [seller, setSeller] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const deferredSearch = useDeferredValue(search);

  const sellers = useMemo(() => {
    const names = new Set<string>();
    for (const sale of sales ?? []) {
      if (sale.sellerName) names.add(sale.sellerName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [sales]);

  const filtered = useMemo(() => {
    const list = sales ?? [];
    const query = deferredSearch.trim().toLowerCase();
    const now = new Date();
    return list.filter((sale) => {
      if (filter === 'unsynced' && sale.syncState === 'synced') return false;
      if (filter !== 'all' && filter !== 'unsynced' && sale.status !== filter) return false;
      if (!inDateFilter(sale.createdAt, dateFilter, now)) return false;
      if (seller !== 'all' && (sale.sellerName ?? '') !== seller) return false;
      if (!query) return true;
      return [sale.number, sale.customerName ?? '', sale.sellerName ?? ''].some((value) => value.toLowerCase().includes(query));
    });
  }, [sales, deferredSearch, filter, dateFilter, seller]);

  const pager = usePagination(filtered, { resetKey: `${deferredSearch}|${filter}|${dateFilter}|${seller}` });
  const activeExtraFilters = (dateFilter !== 'all' ? 1 : 0) + (seller !== 'all' ? 1 : 0);

  if (loading) return <LoadingBlock label={t('Chargement des ventes…')} />;

  return (
    <div>
      <PageHeader
        title={t('Ventes')}
        description={t('Historique des ventes, paiements et crédits.')}
        action={
          <Link href="/sales/new">
            <Button>
              <Plus className="h-4 w-4" /> {t('Nouvelle vente')}
            </Button>
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={t('Numéro, client, vendeur…')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            aria-label={t('Rechercher une vente')}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === item.value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {t(item.label)}
            </button>
            ))}
          </div>
          <PageSizeSelect value={pager.pageSize} onChange={pager.setPageSize} total={pager.total} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setFiltersOpen((open) => !open)}
        aria-expanded={filtersOpen}
        className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 sm:hidden"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" /> {t('Filtres')}
        {activeExtraFilters > 0 ? (
          <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{activeExtraFilters}</span>
        ) : null}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
      </button>

      <div className={`${filtersOpen ? 'flex' : 'hidden'} mb-4 flex-col gap-3 sm:flex sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex flex-wrap gap-1.5">
          {DATE_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setDateFilter(item.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                dateFilter === item.value ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        <Select
          value={seller}
          onChange={(event) => setSeller(event.target.value)}
          aria-label={t('Filtrer par vendeur')}
          wrapperClassName="w-full sm:w-56"
        >
          <option value="all">{t('Tous les vendeurs')}</option>
          {sellers.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title={sales && sales.length > 0 ? t('Aucune vente ne correspond') : t('Aucune vente pour le moment')}
          description={sales && sales.length > 0 ? t('Changez le filtre ou la recherche.') : t('Encaissez votre première vente depuis la caisse.')}
          action={
            !sales || sales.length === 0 ? (
              <Link href="/sales/new">
                <Button>
                  <Plus className="h-4 w-4" /> {t('Nouvelle vente')}
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {pager.pageItems.map((sale) => {
              const remaining = Math.max(0, sale.total - sale.paidAmount);
              return (
                <li key={sale.id}>
                  <Link href={`/sales/${sale.id}`} className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-slate-50 sm:px-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{sale.number}</span>
                        <SaleStatusBadge status={sale.status} />
                        <SyncStateBadge state={sale.syncState} />
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {formatDateTime(sale.createdAt)} · {sale.customerName ?? t('Client de passage')}
                        {sale.sellerName ? ` · ${sale.sellerName}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-slate-900">{formatAr(sale.total)}</p>
                      <p className={`mt-0.5 text-xs ${remaining > 0 ? 'font-medium text-red-600' : 'text-slate-500'}`}>
                        {remaining > 0 ? t('Reste {amount}', { amount: formatAr(remaining) }) : t('Soldée')}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {filtered.length > 0 ? (
        <Pagination
          page={pager.page}
          pageSize={pager.pageSize}
          total={pager.total}
          from={pager.from}
          to={pager.to}
          totalPages={pager.totalPages}
          onPageChange={pager.setPage}
        />
      ) : null}
    </div>
  );
}
