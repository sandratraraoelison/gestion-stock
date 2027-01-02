'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { Phone, Plus, Search, Users } from 'lucide-react';
import { CustomerDto } from '@gestion/shared';
import { CustomerFormModal } from '@/components/customers/CustomerFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { listCustomers } from '@/lib/offline/repository';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function CustomersPage() {
  const t = useT();
  const { data: customers, loading } = useLiveQuery<CustomerDto[]>(() => listCustomers());
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const list = customers ?? [];
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return list;
    return list.filter((customer) =>
      [customer.name, customer.phone ?? '', customer.address ?? ''].some((value) => value.toLowerCase().includes(query)),
    );
  }, [customers, deferredSearch]);

  const pager = usePagination(filtered, { resetKey: deferredSearch });

  const totalCredit = (customers ?? []).reduce((sum, customer) => sum + customer.creditBalance, 0);

  if (loading) return <LoadingBlock label={t('Chargement des clients…')} />;

  return (
    <div>
      <PageHeader
        title={t('Clients')}
        description={
          customers && customers.length > 0
            ? t('{n} client(s) · {amount} de crédit en cours', { n: customers.length, amount: formatAr(totalCredit) })
            : t('Fiches clients et suivi des crédits.')
        }
        action={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" /> {t('Nouveau client')}
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={t('Nom, téléphone, quartier…')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            aria-label={t('Rechercher un client')}
          />
        </div>
        <PageSizeSelect value={pager.pageSize} onChange={pager.setPageSize} total={pager.total} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={search ? t('Aucun client trouvé') : t('Aucun client enregistré')}
          description={search ? t('Essayez un autre mot-clé.') : t('Ajoutez un client pour suivre ses crédits et ses ventes.')}
          action={
            !search ? (
              <Button onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" /> {t('Nouveau client')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {pager.pageItems.map((customer) => (
            <Link key={customer.id} href={`/customers/${customer.id}`} className="group">
              <Card className="flex items-center gap-4 transition-all group-hover:border-brand-200 group-hover:shadow-md">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                  {initials(customer.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{customer.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    {customer.phone ? (
                      <>
                        <Phone className="h-3 w-3" /> {customer.phone}
                      </>
                    ) : (
                      t('Pas de téléphone')
                    )}
                    {customer.address ? ` · ${customer.address}` : ''}
                  </p>
                </div>
                {customer.creditBalance > 0 ? (
                  <div className="shrink-0 text-right">
                    <Badge tone="warning">{t('Crédit')}</Badge>
                    <p className="mt-1 text-sm font-semibold text-amber-800">{formatAr(customer.creditBalance)}</p>
                  </div>
                ) : (
                  <Badge tone="success">{t('À jour')}</Badge>
                )}
              </Card>
            </Link>
            ))}
          </div>
          <Pagination
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            from={pager.from}
            to={pager.to}
            totalPages={pager.totalPages}
            onPageChange={pager.setPage}
          />
        </>
      )}

      <CustomerFormModal open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
