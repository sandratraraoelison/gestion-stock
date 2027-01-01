'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, ReceiptText, Search } from 'lucide-react';
import { SaleStatus } from '@gestion/shared';
import { SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { formatAr, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { LocalSale } from '@/lib/offline/overlay';
import { listSales } from '@/lib/offline/repository';

type Filter = 'all' | SaleStatus | 'unsynced';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'PAID', label: 'Payées' },
  { value: 'PARTIAL', label: 'Partielles' },
  { value: 'CREDIT', label: 'Crédit' },
  { value: 'unsynced', label: 'À synchroniser' },
];

export default function SalesPage() {
  const t = useT();
  const { data: sales, loading } = useLiveQuery<LocalSale[]>(() => listSales());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const list = sales ?? [];
    const query = deferredSearch.trim().toLowerCase();
    return list.filter((sale) => {
      if (filter === 'unsynced' && sale.syncState === 'synced') return false;
      if (filter !== 'all' && filter !== 'unsynced' && sale.status !== filter) return false;
      if (!query) return true;
      return [sale.number, sale.customerName ?? '', sale.sellerName ?? ''].some((value) => value.toLowerCase().includes(query));
    });
  }, [sales, deferredSearch, filter]);

  const pager = usePagination(filtered, { resetKey: `${deferredSearch}|${filter}` });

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
          <PageSizeSelect value={pager.pageSize} onChange={pager.setPageSize} />
        </div>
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
