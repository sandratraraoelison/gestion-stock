'use client';

import { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { PaymentMethod } from '@gestion/shared';
import { formatAr, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { listSales } from '@/lib/offline/repository';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { paymentMethodLabel } from '@/lib/labels';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

const METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD'];

function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Clôture de caisse : chiffres du jour, paiements par mode et ventes par vendeur. */
export function DailyClosingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const { data: sales } = useLiveQuery(() => listSales());

  const report = useMemo(() => {
    const now = new Date();
    const todayKey = dayKey(now);
    const todaySales = (sales ?? []).filter((sale) => dayKey(new Date(sale.createdAt)) === todayKey);

    const paymentsTotal: Record<PaymentMethod, number> = { CASH: 0, MOBILE_MONEY: 0, CARD: 0 };
    let todayCollected = 0;
    for (const sale of todaySales) {
      for (const payment of sale.payments) {
        if (dayKey(new Date(payment.createdAt)) !== todayKey) continue;
        paymentsTotal[payment.method] += payment.amount;
        todayCollected += payment.amount;
      }
    }

    const sellers = new Map<string, { count: number; total: number }>();
    let total = 0;
    let credit = 0;
    for (const sale of todaySales) {
      total += sale.total;
      credit += Math.max(0, sale.total - sale.paidAmount);
      const name = sale.sellerName ?? t('Vendeur');
      const current = sellers.get(name) ?? { count: 0, total: 0 };
      current.count += 1;
      current.total += sale.total;
      sellers.set(name, current);
    }

    return {
      date: now,
      count: todaySales.length,
      total,
      credit,
      todayCollected,
      paymentsTotal,
      sellers: Array.from(sellers.entries()).sort((a, b) => b[1].total - a[1].total),
    };
  }, [sales, t]);

  const onCsv = () => {
    const lines: string[] = [];
    const esc = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    lines.push([esc(t('Clôture du jour')), esc(formatDateTime(report.date.toISOString()))].join(';'));
    lines.push('');
    lines.push([esc(t('Ventes du jour')), esc(report.total)].join(';'));
    lines.push([esc(t('Nombre de ventes')), esc(report.count)].join(';'));
    lines.push([esc(t('Encaissé aujourd’hui')), esc(report.todayCollected)].join(';'));
    lines.push([esc(t('Crédit du jour')), esc(report.credit)].join(';'));
    lines.push('');
    lines.push(esc(t('Par mode de paiement')));
    for (const method of METHODS) {
      lines.push([esc(t(paymentMethodLabel(method))), esc(report.paymentsTotal[method])].join(';'));
    }
    lines.push('');
    lines.push(esc(t('Par vendeur')));
    for (const [name, value] of report.sellers) {
      lines.push([esc(name), esc(value.count), esc(value.total)].join(';'));
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cloture-${dayKey(report.date)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Clôture du jour')}
      description={formatDateTime(report.date.toISOString())}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> {t('Imprimer')}
          </Button>
          <Button variant="outline" onClick={onCsv}>
            <Download className="h-4 w-4" /> {t('Télécharger en CSV')}
          </Button>
          <Button onClick={onClose}>{t('Fermer')}</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-xs text-slate-500">{t('Ventes du jour')}</p>
          <p className="mt-0.5 text-base font-bold text-slate-900">{formatAr(report.total)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-xs text-slate-500">{t('Nombre de ventes')}</p>
          <p className="mt-0.5 text-base font-bold text-slate-900">{report.count}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-xs text-slate-500">{t('Encaissé aujourd’hui')}</p>
          <p className="mt-0.5 text-base font-bold text-slate-900">{formatAr(report.todayCollected)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-xs text-slate-500">{t('Crédit du jour')}</p>
          <p className={`mt-0.5 text-base font-bold ${report.credit > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {formatAr(report.credit)}
          </p>
        </div>
      </div>

      {report.count === 0 ? (
        <p className="mt-5 text-sm text-slate-500">{t('Aucune vente aujourd’hui.')}</p>
      ) : (
        <>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-900">{t('Par mode de paiement')}</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {METHODS.map((method) => (
              <li key={method} className="flex items-center justify-between py-2">
                <span className="text-slate-600">{t(paymentMethodLabel(method))}</span>
                <span className="font-semibold text-slate-900">{formatAr(report.paymentsTotal[method])}</span>
              </li>
            ))}
          </ul>

          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-900">{t('Par vendeur')}</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {report.sellers.map(([name, value]) => (
              <li key={name} className="flex items-center justify-between py-2">
                <span className="text-slate-600">
                  {name} <span className="text-xs text-slate-400">· {t('{n} vente(s)', { n: value.count })}</span>
                </span>
                <span className="font-semibold text-slate-900">{formatAr(value.total)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
