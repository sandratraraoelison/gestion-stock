'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Banknote, CloudDownload, FileText, TriangleAlert, User } from 'lucide-react';
import { paymentMethodLabel } from '@/lib/labels';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/settings/SettingsContext';
import { downloadInvoice } from '@/lib/api/client';
import { vatFromGross } from '@/lib/domain/vat';
import { formatAr, formatDateTime } from '@/lib/format';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { LocalSale } from '@/lib/offline/overlay';
import { getSale } from '@/lib/offline/repository';
import { PaymentModal } from '@/components/sales/PaymentModal';
import { SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, SectionHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';

export default function SaleDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const sync = useSyncState();
  const t = useT();
  const { settings } = useSettings();
  const { data: sale, loading } = useLiveQuery<LocalSale | null>(() => getSale(id), [id]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const toast = useToast();

  if (loading) return <LoadingBlock label={t('Chargement de la vente…')} />;

  if (!sale) {
    return (
      <EmptyState
        title={t('Vente introuvable')}
        description={t('Cette vente n’existe pas sur cet appareil.')}
        action={
          <Link href="/sales" className="text-sm font-semibold text-brand-700">
            {t('Retour aux ventes')}
          </Link>
        }
      />
    );
  }

  const remaining = Math.max(0, sale.total - sale.paidAmount);

  const onInvoice = async () => {
    setInvoiceError(null);
    setInvoiceBusy(true);
    try {
      await downloadInvoice(sale.id, `facture-${sale.number}.pdf`, settings.vatEnabled ? settings.vatRate : undefined);
      toast.success(t('Facture téléchargée.'));
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : t('La facture n’a pas pu être générée.'));
      toast.error(err instanceof Error ? err.message : t('La facture n’a pas pu être générée.'));
    } finally {
      setInvoiceBusy(false);
    }
  };

  return (
    <div>
      <Link href="/sales" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> {t('Ventes')}
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t('Vente {number}', { number: sale.number })}</h1>
            <SaleStatusBadge status={sale.status} />
            <SyncStateBadge state={sale.syncState} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {formatDateTime(sale.createdAt)}
            {sale.sellerName ? ` · ${t('Vendeur : {name}', { name: sale.sellerName })}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {remaining > 0 ? (
            <Button onClick={() => setPaymentOpen(true)}>
              <Banknote className="h-4 w-4" /> {t('Encaisser un paiement')}
            </Button>
          ) : null}
          <Button
            variant="outline"
            onClick={onInvoice}
            loading={invoiceBusy}
            disabled={sale.syncState !== 'synced'}
            title={sale.syncState !== 'synced' ? t('La facture PDF sera disponible après la synchronisation.') : t('Télécharger la facture PDF')}
          >
            <CloudDownload className="h-4 w-4" /> {t('Facture PDF')}
          </Button>
        </div>
      </div>

      {sale.syncState === 'conflict' ? (
        <div className="mb-5">
          <Alert tone="error">
            <span className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t('Cette vente n’a pas pu être synchronisée')}
                {sale.syncError ? ` : ${sale.syncError}` : '.'} {t('Ouvrez le panneau de synchronisation (badge en haut) pour la réessayer ou l’annuler.')}
              </span>
            </span>
          </Alert>
        </div>
      ) : null}
      {sale.syncState === 'pending' ? (
        <div className="mb-5">
          <Alert tone="info">
            {sync.online
              ? t('Vente en attente d’envoi vers le serveur. La facture PDF sera disponible juste après.')
              : t('Vente enregistrée hors ligne. Elle sera envoyée et numérotée dès le retour de la connexion.')}
          </Alert>
        </div>
      ) : null}
      {invoiceError ? (
        <div className="mb-5">
          <Alert tone="error">{invoiceError}</Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card padded={false}>
            <div className="px-5 pt-5">
              <SectionHeader title={t('Articles')} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">{t('Produit')}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{t('Qté')}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{t('Prix unit.')}</th>
                    <th className="px-5 py-2.5 text-right font-medium">{t('Total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sale.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 font-medium text-slate-900">{item.productName}</td>
                      <td className="px-3 py-3 text-right text-slate-600">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatAr(item.unitPrice)}</td>
                      <td className="px-5 py-3 text-right font-medium text-slate-900">{formatAr(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-2 border-t border-slate-100 px-5 py-4 text-sm">
              {settings.vatEnabled ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('Total hors taxe')}</span>
                    <span className="text-slate-900">{formatAr(sale.total - vatFromGross(sale.total, settings.vatRate))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('TVA ({rate} %)', { rate: settings.vatRate })}</span>
                    <span className="text-slate-900">{formatAr(vatFromGross(sale.total, settings.vatRate))}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Total')}</span>
                <span className="font-semibold text-slate-900">{formatAr(sale.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Payé')}</span>
                <span className="font-medium text-slate-900">{formatAr(sale.paidAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="font-medium text-slate-700">{t('Reste à payer')}</span>
                <span className={`font-bold ${remaining > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatAr(remaining)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeader
              title={t('Paiements')}
              description={sale.payments.length > 0 ? t('{n} paiement(s) enregistré(s)', { n: sale.payments.length }) : undefined}
            />
            {sale.payments.length === 0 ? (
              <p className="text-sm text-slate-500">{t('Aucun paiement reçu pour cette vente.')}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sale.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="flex items-center gap-2 text-slate-600">
                      <FileText className="h-4 w-4 text-slate-400" /> {t(paymentMethodLabel(payment.method))} · {formatDateTime(payment.createdAt)}
                    </span>
                    <span className="font-semibold text-slate-900">{formatAr(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionHeader title={t('Client')} />
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <User className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                {sale.customerId ? (
                  <Link href={`/customers/${sale.customerId}`} className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                    {sale.customerName ?? t('Client')}
                  </Link>
                ) : (
                  <p className="text-sm font-semibold text-slate-900">{t('Client de passage')}</p>
                )}
                <p className="mt-0.5 text-xs text-slate-500">{sale.customerId ? t('Voir la fiche client') : t('Aucun compte client associé')}</p>
              </div>
            </div>
            {sale.note ? (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">{t('Note : {note}', { note: sale.note })}</p>
            ) : null}
          </Card>
        </div>
      </div>

      <PaymentModal open={paymentOpen} onClose={() => setPaymentOpen(false)} sale={sale} />
    </div>
  );
}
