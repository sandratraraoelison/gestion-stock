'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Banknote, MapPin, Pencil, Phone, ReceiptText } from 'lucide-react';
import { CustomerDto } from '@gestion/shared';
import { CustomerFormModal } from '@/components/customers/CustomerFormModal';
import { PaymentModal } from '@/components/sales/PaymentModal';
import { SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { StatCard } from '@/components/ui/StatCard';
import { formatAr, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { LocalSale } from '@/lib/offline/overlay';
import { getCustomer, listSales } from '@/lib/offline/repository';

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const t = useT();
  const { data, loading } = useLiveQuery<{ customer: CustomerDto | null; sales: LocalSale[] }>(async () => {
    const [customer, allSales] = await Promise.all([getCustomer(id), listSales()]);
    return { customer, sales: allSales.filter((sale) => sale.customerId === id) };
  }, [id]);

  const [editOpen, setEditOpen] = useState(false);
  const [paymentSale, setPaymentSale] = useState<LocalSale | null>(null);

  const customer = data?.customer ?? null;
  const sales = useMemo(() => data?.sales ?? [], [data]);
  const creditSales = useMemo(() => sales.filter((sale) => sale.total > sale.paidAmount), [sales]);
  const creditPager = usePagination(creditSales, { pageSize: 10 });
  const historyPager = usePagination(sales, { pageSize: 10 });

  if (loading) return <LoadingBlock label={t('Chargement du client…')} />;

  if (!customer) {
    return (
      <EmptyState
        title={t('Client introuvable')}
        description={t('Ce client n’existe pas sur cet appareil.')}
        action={
          <Link href="/customers" className="text-sm font-semibold text-brand-700">
            {t('Retour aux clients')}
          </Link>
        }
      />
    );
  }

  const totalPurchases = sales.reduce((sum, sale) => sum + sale.total, 0);

  return (
    <div>
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('Clients')}
      </Link>

      <PageHeader
        title={customer.name}
        description={[customer.phone, customer.address].filter(Boolean).join(' · ') || t('Fiche client')}
        action={
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" /> {t('Modifier')}
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t('Crédit en cours')}
          value={formatAr(customer.creditBalance)}
          hint={customer.creditBalance > 0 ? t('Montant restant à encaisser') : t('Le client est à jour')}
          icon={<Banknote className="h-5 w-5" />}
          tone={customer.creditBalance > 0 ? 'amber' : 'brand'}
        />
        <StatCard
          label={t('Total des achats')}
          value={formatAr(totalPurchases)}
          hint={t('{n} vente(s)', { n: sales.length })}
          icon={<ReceiptText className="h-5 w-5" />}
          tone="sky"
        />
        <Card className="flex flex-col justify-center gap-2 text-sm">
          <p className="flex items-center gap-2 text-slate-600">
            <Phone className="h-4 w-4 text-slate-400" /> {customer.phone ?? t('Pas de téléphone')}
          </p>
          <p className="flex items-center gap-2 text-slate-600">
            <MapPin className="h-4 w-4 text-slate-400" /> {customer.address ?? t('Pas d’adresse')}
          </p>
          <p className="text-xs text-slate-400">{t('Client depuis le {date}', { date: formatDateTime(customer.createdAt) })}</p>
        </Card>
      </div>

      <div className="space-y-5">
        {creditSales.length > 0 ? (
          <Card>
            <SectionHeader
              title={t('Crédits à encaisser')}
              description={t('Encaisser un paiement partiel ou total sur une vente.')}
              action={<PageSizeSelect value={creditPager.pageSize} onChange={creditPager.setPageSize} total={creditPager.total} />}
            />
            <ul className="divide-y divide-slate-100">
              {creditPager.pageItems.map((sale) => {
                const remaining = sale.total - sale.paidAmount;
                return (
                  <li key={sale.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/sales/${sale.id}`} className="text-sm font-semibold text-slate-900 hover:text-brand-700">
                          {sale.number}
                        </Link>
                        <SaleStatusBadge status={sale.status} />
                        <SyncStateBadge state={sale.syncState} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(sale.createdAt)} · {t('Total {total} · Payé {paid}', { total: formatAr(sale.total), paid: formatAr(sale.paidAmount) })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-red-600">{formatAr(remaining)}</span>
                      <Button size="sm" onClick={() => setPaymentSale(sale)}>
                        <Banknote className="h-3.5 w-3.5" /> {t('Encaisser')}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={creditPager.page}
              pageSize={creditPager.pageSize}
              total={creditPager.total}
              from={creditPager.from}
              to={creditPager.to}
              totalPages={creditPager.totalPages}
              onPageChange={creditPager.setPage}
            />
          </Card>
        ) : null}

        <Card>
          <SectionHeader
            title={t('Historique des ventes')}
            action={<PageSizeSelect value={historyPager.pageSize} onChange={historyPager.setPageSize} total={historyPager.total} />}
          />
          {sales.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">{t('Aucune vente pour ce client.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {historyPager.pageItems.map((sale) => (
                <li key={sale.id}>
                  <Link href={`/sales/${sale.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-slate-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{sale.number}</span>
                        <SaleStatusBadge status={sale.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(sale.createdAt)}</p>
                    </div>
                    <span className="text-sm font-semibold text-slate-900">{formatAr(sale.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={historyPager.page}
            pageSize={historyPager.pageSize}
            total={historyPager.total}
            from={historyPager.from}
            to={historyPager.to}
            totalPages={historyPager.totalPages}
            onPageChange={historyPager.setPage}
          />
        </Card>
      </div>

      <CustomerFormModal open={editOpen} onClose={() => setEditOpen(false)} customer={customer} />
      <PaymentModal open={Boolean(paymentSale)} onClose={() => setPaymentSale(null)} sale={paymentSale} />
    </div>
  );
}
