'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, Banknote, ClipboardList, PackageX, ReceiptText, TrendingUp, Wallet } from 'lucide-react';
import { DashboardSummary } from '@gestion/shared';
import { Badge, SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { DailyClosingModal } from '@/components/reports/DailyClosingModal';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';
import { computeDashboardSummary } from '@/lib/domain/dashboard';
import { formatAr, formatDateTime, formatDayLabel } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { listCustomers, listProducts, listSales } from '@/lib/offline/repository';

function deltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function DeltaBadge({ value, label }: { value: number | null; label: string }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${up ? 'text-emerald-700' : 'text-red-600'}`}>
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(value)} % {label}
    </span>
  );
}

export default function DashboardPage() {
  const t = useT();
  const sync = useSyncState();
  const [closingOpen, setClosingOpen] = useState(false);
  const { data, loading } = useLiveQuery<DashboardSummary>(async () => {
    const [products, customers, sales] = await Promise.all([listProducts(), listCustomers(), listSales()]);
    return computeDashboardSummary(products, customers, sales);
  });

  if (loading || !data) return <LoadingBlock label={t('Préparation du tableau de bord…')} />;

  const maxDaily = Math.max(1, ...data.daily.map((day) => day.total));
  const previousDayTotal = data.daily[data.daily.length - 2]?.total ?? 0;
  const weekTotal = data.daily.reduce((sum, day) => sum + day.total, 0);
  const syncLabel = !sync.online
    ? t('Hors ligne')
    : sync.pendingCount > 0
      ? t('{n} opération(s) en attente d’envoi', { n: sync.pendingCount })
      : sync.lastSyncAt
        ? t('Dernière synchronisation : {date}', { date: formatDateTime(sync.lastSyncAt) })
        : t('En ligne');

  return (
    <div>
      <PageHeader
        title={t('Tableau de bord')}
        description={t('Un coup d’œil sur l’activité de votre boutique.')}
        action={
          <Button variant="outline" onClick={() => setClosingOpen(true)}>
            <ClipboardList className="h-4 w-4" /> {t('Clôture du jour')}
          </Button>
        }
      />

      <Card className="mb-5">
        <SectionHeader title={t('Aujourd’hui')} description={t('Les chiffres du jour, mis à jour en direct.')} />
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
          <div>
            <dt className="text-xs text-slate-500">{t('Ventes du jour')}</dt>
            <dd className="mt-0.5 text-lg font-bold text-slate-900">{formatAr(data.todaySalesTotal)}</dd>
            <dd>
              <DeltaBadge value={deltaPercent(data.todaySalesTotal, previousDayTotal)} label={t('vs hier')} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('Nombre de ventes')}</dt>
            <dd className="mt-0.5 text-lg font-bold text-slate-900">{data.todaySalesCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('Panier moyen')}</dt>
            <dd className="mt-0.5 text-lg font-bold text-slate-900">{formatAr(data.todayAverageBasket ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('Encaissé aujourd’hui')}</dt>
            <dd className="mt-0.5 text-lg font-bold text-slate-900">{formatAr(data.todayCollected)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('Crédit du jour')}</dt>
            <dd className={`mt-0.5 text-lg font-bold ${(data.todayCredit ?? 0) > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
              {formatAr(data.todayCredit ?? 0)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            {t('7 derniers jours : {amount}', { amount: formatAr(weekTotal) })}{' '}
            <DeltaBadge value={deltaPercent(weekTotal, data.previousWeekTotal ?? 0)} label={t('vs semaine précédente')} />
          </span>
          <span>{syncLabel}</span>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('Ventes du jour')}
          value={formatAr(data.todaySalesTotal)}
          hint={t('{n} vente(s) aujourd’hui', { n: data.todaySalesCount })}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label={t('Encaissé aujourd’hui')}
          value={formatAr(data.todayCollected)}
          hint={t('Paiements reçus, crédits compris')}
          icon={<Banknote className="h-5 w-5" />}
          tone="sky"
        />
        <StatCard
          label={t('Crédits clients')}
          value={formatAr(data.totalCredit)}
          hint={t('{n} client(s) au total', { n: data.customersCount })}
          icon={<Wallet className="h-5 w-5" />}
          tone={data.totalCredit > 0 ? 'amber' : 'brand'}
        />
        <StatCard
          label={t('Alertes de stock')}
          value={String(data.lowStock.length)}
          hint={t('{n} produits au catalogue', { n: data.productsCount })}
          icon={<PackageX className="h-5 w-5" />}
          tone={data.lowStock.length > 0 ? 'red' : 'brand'}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionHeader title={t('Ventes des 7 derniers jours')} description={t('Montant total des ventes par jour.')} />
          {data.daily.every((day) => day.total === 0) ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-500">{t('Aucune vente sur la période.')}</div>
          ) : (
            <div className="flex h-48 items-end gap-2 sm:gap-3">
              {data.daily.map((day) => (
                <div key={day.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[11px] font-medium text-slate-600 opacity-0 transition-opacity group-hover:opacity-100">
                    {formatAr(day.total)}
                  </span>
                  <div
                    className="w-full max-w-12 rounded-t-lg bg-brand-500 transition-colors group-hover:bg-brand-600"
                    style={{ height: `${Math.max(4, Math.round((day.total / maxDaily) * 100))}%` }}
                    title={`${formatDayLabel(day.date)} : ${formatAr(day.total)} (${t('{n} vente(s)', { n: day.count })})`}
                  />
                  <span className="text-[11px] text-slate-500">{formatDayLabel(day.date)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionHeader
            title={t('Stock bas')}
            action={
              <Link href="/products" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
                {t('Produits')} <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {data.lowStock.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t('Aucun produit en alerte. Votre stock est sain.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.lowStock.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-sm font-medium text-slate-800">{product.name}</span>
                  {product.stockQty <= 0 ? (
                    <Badge tone="danger">{t('Rupture')}</Badge>
                  ) : (
                    <Badge tone="warning">
                      {t('{n} {unit} restant(s)', { n: product.stockQty, unit: product.unit })}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionHeader
            title={t('Dernières ventes')}
            action={
              <Link href="/sales" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
                {t('Tout voir')} <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {data.recentSales.length === 0 ? (
            <EmptyState
              icon={<ReceiptText className="h-5 w-5" />}
              title={t('Pas encore de vente')}
              description={t('Créez votre première vente depuis la caisse.')}
              action={
                <Link href="/sales/new" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                  {t('Ouvrir la caisse')}
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentSales.map((sale) => (
                <li key={sale.id}>
                  <Link href={`/sales/${sale.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {sale.number} <span className="font-normal text-slate-500">· {sale.customerName ?? t('Client de passage')}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(sale.createdAt)} · {t('{n} article(s)', { n: sale.items.reduce((sum, item) => sum + item.quantity, 0) })}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-semibold text-slate-900">{formatAr(sale.total)}</span>
                      <div className="flex items-center gap-1.5">
                        <SyncStateBadge state={(sale as { syncState?: 'synced' | 'pending' | 'conflict' }).syncState ?? 'synced'} />
                        <SaleStatusBadge status={sale.status} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <SectionHeader title={t('Meilleures ventes')} description={t('Sur les 7 derniers jours.')} />
          {data.topProducts.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t('Pas encore de statistiques.')}</p>
          ) : (
            <ol className="space-y-3">
              {data.topProducts.map((product, index) => (
                <li key={product.productId} className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{product.productName}</p>
                    <p className="text-xs text-slate-500">{t('{n} vendu(s)', { n: product.quantity })}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-slate-900">{formatAr(product.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <DailyClosingModal open={closingOpen} onClose={() => setClosingOpen(false)} />
    </div>
  );
}
