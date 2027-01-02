'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Percent, Printer, RotateCcw, TrendingUp, Wallet } from 'lucide-react';
import { PaymentMethod, PeriodReportDto, StockValuationDto } from '@gestion/shared';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { Alert, LoadingBlock } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { StatCard } from '@/components/ui/StatCard';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth/AuthContext';
import { reportsApi } from '@/lib/api/client';
import { formatAr } from '@/lib/format';
import { paymentMethodLabel } from '@/lib/labels';
import { useT } from '@/lib/i18n';

const METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD'];

type Preset = 'today' | '7d' | '30d' | 'month' | 'lastMonth' | 'custom';

function toDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  const today = toDateInput(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: toDateInput(start), to: today };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return { from: toDateInput(start), to: today };
  }
  if (preset === 'month') {
    return { from: toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  }
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 0);
  return { from: toDateInput(start), to: toDateInput(end) };
}

const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Aujourd’hui' },
  { value: '7d', label: '7 derniers jours' },
  { value: '30d', label: '30 derniers jours' },
  { value: 'month', label: 'Ce mois' },
  { value: 'lastMonth', label: 'Mois dernier' },
];

export default function ReportsPage() {
  const t = useT();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const toast = useToast();

  const initial = useMemo(() => presetRange('30d'), []);
  const [preset, setPreset] = useState<Preset>('30d');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [report, setReport] = useState<PeriodReportDto | null>(null);
  const [stock, setStock] = useState<StockValuationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fromIso = new Date(`${from}T00:00:00`).toISOString();
      const toIso = new Date(`${to}T23:59:59.999`).toISOString();
      const [nextReport, nextStock] = await Promise.all([
        reportsApi.period(fromIso, toIso, new Date().getTimezoneOffset()),
        reportsApi.stock(),
      ]);
      setReport(nextReport);
      setStock(nextStock);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger les rapports.'));
    } finally {
      setLoading(false);
    }
  }, [isOwner, from, to, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyPreset = (value: Preset) => {
    setPreset(value);
    const range = presetRange(value);
    setFrom(range.from);
    setTo(range.to);
  };

  const onExportSales = async () => {
    setExporting(true);
    try {
      const fromIso = new Date(`${from}T00:00:00`).toISOString();
      const toIso = new Date(`${to}T23:59:59.999`).toISOString();
      await reportsApi.downloadSalesCsv(fromIso, toIso);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('L’export CSV n’a pas pu être généré.'));
    } finally {
      setExporting(false);
    }
  };

  const onExportStock = () => {
    if (!stock) return;
    const esc = (value: string | number | null) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const lines = [['Produit', 'Code', 'Stock', 'Unité', 'Prix d’achat', 'Valeur'].map(esc).join(';')];
    for (const item of stock.items) {
      lines.push([item.name, item.sku, item.stockQty, item.unit, item.costPrice ?? '', item.value].map(esc).join(';'));
    }
    lines.push('');
    lines.push([esc(t('Valeur du stock')), esc(stock.totalValue)].join(';'));
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `valorisation-stock-${toDateInput(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  if (!isOwner) {
    return (
      <div>
        <PageHeader title={t('Rapports')} description={t('Chiffre d’affaires, bénéfice, marge et valeur du stock.')} />
        <Alert tone="info">{t('Réservé au patron.')}</Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('Rapports')}
        description={t('Chiffre d’affaires, bénéfice, marge et valeur du stock.')}
        action={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> {t('Imprimer')}
            </Button>
            <Button variant="outline" onClick={onExportSales} loading={exporting}>
              <Download className="h-4 w-4" /> {t('Exporter les ventes (CSV)')}
            </Button>
          </>
        }
      />

      <Card className="mb-5">
        <SectionHeader title={t('Période')} description={t('Les ventes annulées ne sont pas comptées. Les retours sont déduits.')} />
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => applyPreset(item.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  preset === item.value ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Input
              label={t('Du')}
              type="date"
              value={from}
              onChange={(event) => {
                setPreset('custom');
                setFrom(event.target.value);
              }}
              wrapperClassName="w-40"
            />
            <Input
              label={t('Au')}
              type="date"
              value={to}
              onChange={(event) => {
                setPreset('custom');
                setTo(event.target.value);
              }}
              wrapperClassName="w-40"
            />
          </div>
        </div>
      </Card>

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {loading && !report ? (
        <LoadingBlock label={t('Chargement des rapports…')} />
      ) : report ? (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t('Chiffre d’affaires')} value={formatAr(report.revenue)} hint={t('{n} vente(s)', { n: report.salesCount })} icon={<TrendingUp className="h-5 w-5" />} tone="brand" />
            <StatCard label={t('Bénéfice')} value={formatAr(report.profit)} hint={t('Coût d’achat {amount}', { amount: formatAr(report.cost) })} icon={<Wallet className="h-5 w-5" />} tone={report.profit >= 0 ? 'brand' : 'amber'} />
            <StatCard label={t('Marge')} value={`${report.marginRate} %`} hint={t('Bénéfice / chiffre d’affaires')} icon={<Percent className="h-5 w-5" />} tone="brand" />
            <StatCard label={t('Retours')} value={formatAr(report.returnsTotal)} hint={t('Encaissé {amount}', { amount: formatAr(report.collected) })} icon={<RotateCcw className="h-5 w-5" />} tone={report.returnsTotal > 0 ? 'amber' : 'brand'} />
          </div>

          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            <Card>
              <SectionHeader title={t('Par mode de paiement')} description={`${t('Encaissé')} ${formatAr(report.collected)} · ${t('Crédit')} ${formatAr(report.credit)}`} />
              <ul className="divide-y divide-slate-100 text-sm">
                {METHODS.map((method) => (
                  <li key={method} className="flex items-center justify-between py-2">
                    <span className="text-slate-600">{t(paymentMethodLabel(method))}</span>
                    <span className="font-semibold text-slate-900">{formatAr(report.byPaymentMethod[method] ?? 0)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <SectionHeader title={t('Par vendeur')} />
              {report.bySeller.length === 0 ? (
                <p className="text-sm text-slate-500">{t('Aucune vente sur la période.')}</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {report.bySeller.map((seller) => (
                    <li key={seller.name} className="flex items-center justify-between py-2">
                      <span className="text-slate-600">
                        {seller.name} <span className="text-xs text-slate-400">· {t('{n} vente(s)', { n: seller.count })}</span>
                      </span>
                      <span className="font-semibold text-slate-900">{formatAr(seller.revenue)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card padded={false} className="mb-5">
            <div className="px-5 pt-5">
              <SectionHeader title={t('Ventes et bénéfice par jour')} />
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">{t('Date')}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{t('Ventes')}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{t('Bénéfice')}</th>
                    <th className="px-5 py-2.5 text-right font-medium">{t('Nombre de ventes')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.daily.map((day) => (
                    <tr key={day.date}>
                      <td className="px-5 py-2 text-slate-700">{day.date}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{formatAr(day.revenue)}</td>
                      <td className={`px-3 py-2 text-right font-medium ${day.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {formatAr(day.profit)}
                      </td>
                      <td className="px-5 py-2 text-right text-slate-600">{day.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card padded={false} className="mb-5">
            <div className="px-5 pt-5">
              <SectionHeader title={t('Meilleures ventes')} description={t('Sur la période choisie.')} />
            </div>
            {report.topProducts.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">{t('Aucune vente sur la période.')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">{t('Produit')}</th>
                      <th className="px-3 py-2.5 text-right font-medium">{t('Quantité')}</th>
                      <th className="px-3 py-2.5 text-right font-medium">{t('Chiffre d’affaires')}</th>
                      <th className="px-5 py-2.5 text-right font-medium">{t('Bénéfice')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.topProducts.map((product) => (
                      <tr key={product.productId}>
                        <td className="px-5 py-2.5 font-medium text-slate-900">{product.productName}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{product.quantity}</td>
                        <td className="px-3 py-2.5 text-right text-slate-700">{formatAr(product.revenue)}</td>
                        <td className={`px-5 py-2.5 text-right font-medium ${product.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                          {formatAr(product.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card padded={false}>
            <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5">
              <SectionHeader
                title={t('Valorisation du stock')}
                description={
                  stock
                    ? `${t('{n} produits', { n: stock.productsCount })} · ${t('{n} unités', { n: stock.totalUnits })}`
                    : undefined
                }
              />
              <Button variant="outline" size="sm" onClick={onExportStock} disabled={!stock}>
                <Download className="h-3.5 w-3.5" /> {t('Exporter la valorisation (CSV)')}
              </Button>
            </div>
            {stock ? (
              <div className="px-5 pb-2">
                {stock.missingCostCount > 0 ? (
                  <Alert tone="warning">
                    {t('Prix d’achat manquant pour {n} produit(s) : la marge et la valeur sont sous-estimées.', { n: stock.missingCostCount })}
                  </Alert>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-6 text-sm">
                  <p>
                    <span className="text-slate-500">{t('Valeur du stock')} : </span>
                    <span className="text-lg font-bold text-slate-900">{formatAr(stock.totalValue)}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">{t('Total du stock')} : </span>
                    <span className="text-lg font-bold text-slate-900">{t('{n} unités', { n: stock.totalUnits })}</span>
                  </p>
                </div>
              </div>
            ) : null}
            {stock ? (
              <div className="mt-3 max-h-96 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">{t('Produit')}</th>
                      <th className="px-3 py-2.5 text-right font-medium">{t('Stock')}</th>
                      <th className="px-3 py-2.5 text-right font-medium">{t('Prix d’achat')}</th>
                      <th className="px-5 py-2.5 text-right font-medium">{t('Valeur')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stock.items.map((item) => (
                      <tr key={item.productId}>
                        <td className="px-5 py-2.5">
                          <span className="font-medium text-slate-900">{item.name}</span>
                          {item.lowStock ? (
                            <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">{t('Faible')}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {item.stockQty} {item.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {item.costPrice === null ? <span className="text-xs text-slate-400">{t('Aucun')}</span> : formatAr(item.costPrice)}
                        </td>
                        <td className="px-5 py-2.5 text-right font-medium text-slate-900">{formatAr(item.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Card>
        </>
      ) : null}
    </div>
  );
}
