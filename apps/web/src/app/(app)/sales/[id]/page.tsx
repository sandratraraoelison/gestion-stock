'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Banknote, CloudDownload, FileText, RotateCcw, TriangleAlert, User, XCircle } from 'lucide-react';
import { paymentMethodLabel } from '@/lib/labels';
import { useT } from '@/lib/i18n';
import { downloadInvoice, salesApi } from '@/lib/api/client';
import { vatFromGross } from '@/lib/domain/vat';
import { formatAr, formatDateTime } from '@/lib/format';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { LocalSale } from '@/lib/offline/overlay';
import { getSale } from '@/lib/offline/repository';
import { useAuth } from '@/lib/auth/AuthContext';
import { PaymentModal } from '@/components/sales/PaymentModal';
import { CancelSaleModal, ReturnModal } from '@/components/sales/SaleActionModals';
import { SaleStatusBadge, SyncStateBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, SectionHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';

export default function SaleDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const sync = useSyncState();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const t = useT();
  const { data: sale, loading } = useLiveQuery<LocalSale | null>(() => getSale(id), [id]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const [awardBusy, setAwardBusy] = useState<string | null>(null);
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

  const cancelled = sale.status === 'CANCELLED';
  const returnedTotal = sale.returnedTotal ?? 0;
  const net = sale.total - returnedTotal;
  const remaining = Math.max(0, net - sale.paidAmount);
  const vatRate = sale.vatRate ?? 0;
  const vatAmount = vatFromGross(sale.total, vatRate);
  const returns = sale.returns ?? [];
  const canModify = isOwner && sale.syncState === 'synced' && !cancelled;

  const onInvoice = async () => {
    setInvoiceError(null);
    setInvoiceBusy(true);
    try {
      await downloadInvoice(sale.id, `facture-${sale.number}.pdf`);
      toast.success(t('Facture téléchargée.'));
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : t('La facture n’a pas pu être générée.'));
      toast.error(err instanceof Error ? err.message : t('La facture n’a pas pu être générée.'));
    } finally {
      setInvoiceBusy(false);
    }
  };

  const onCreditNote = async (returnId: string, number: string) => {
    setAwardBusy(returnId);
    try {
      await salesApi.downloadCreditNote(returnId, number);
      toast.success(t('Avoir téléchargé.'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('L’avoir PDF n’a pas pu être généré.'));
    } finally {
      setAwardBusy(null);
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
          {remaining > 0 && !cancelled ? (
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
          {canModify ? (
            <Button variant="outline" onClick={() => setReturnOpen(true)} title={t('Retour d’articles')}>
              <RotateCcw className="h-4 w-4" /> {t('Retour')}
            </Button>
          ) : null}
          {canModify && returnedTotal === 0 ? (
            <Button variant="outline" className="text-red-600 hover:bg-red-50" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> {t('Annuler la vente')}
            </Button>
          ) : null}
        </div>
      </div>

      {cancelled ? (
        <div className="mb-5">
          <Alert tone="warning">
            <span className="flex items-start gap-2">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t('Vente annulée le {date}', { date: formatDateTime(sale.cancelledAt ?? sale.updatedAt) })}
                {sale.cancelReason ? ` — ${sale.cancelReason}` : ''}. {t('Les articles ont été remis en stock.')}
              </span>
            </span>
          </Alert>
        </div>
      ) : null}

      {!cancelled && isOwner && sale.syncState !== 'synced' ? (
        <div className="mb-5">
          <Alert tone="info">{t('La synchronisation est nécessaire avant un retour ou une annulation.')}</Alert>
        </div>
      ) : null}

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
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {item.productName}
                        {(item.returnedQty ?? 0) > 0 ? (
                          <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            {t('Retourné : {n}', { n: item.returnedQty ?? 0 })}
                          </span>
                        ) : null}
                      </td>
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
              {vatRate > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('Total hors taxe')}</span>
                    <span className="text-slate-900">{formatAr(sale.total - vatAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('TVA ({rate} %)', { rate: vatRate })}</span>
                    <span className="text-slate-900">{formatAr(vatAmount)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Total')}</span>
                <span className="font-semibold text-slate-900">{formatAr(sale.total)}</span>
              </div>
              {returnedTotal > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('Retourné')}</span>
                    <span className="font-medium text-amber-700">-{formatAr(returnedTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('Net')}</span>
                    <span className="font-semibold text-slate-900">{formatAr(net)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Payé')}</span>
                <span className="font-medium text-slate-900">{formatAr(sale.paidAmount)}</span>
              </div>
              {!cancelled ? (
                <div className="flex justify-between border-t border-slate-100 pt-2">
                  <span className="font-medium text-slate-700">{t('Reste à payer')}</span>
                  <span className={`font-bold ${remaining > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatAr(remaining)}</span>
                </div>
              ) : null}
            </div>
          </Card>

          <Card>
            <SectionHeader title={t('Paiements')} description={sale.payments.length > 0 ? t('{n} paiement(s) enregistré(s)', { n: sale.payments.length }) : undefined} />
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

          {returns.length > 0 ? (
            <Card>
              <SectionHeader title={t('Retours et avoirs')} description={t('{n} avoir(s)', { n: returns.length })} />
              <ul className="divide-y divide-slate-100">
                {returns.map((ret) => (
                  <li key={ret.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {t('Avoir {number}', { number: ret.number })} · {formatAr(ret.total)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(ret.createdAt)} · {ret.items.map((item) => `${item.quantity} × ${item.productName}`).join(', ')}
                        {ret.reason ? ` · ${ret.reason}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onCreditNote(ret.id, ret.number)}
                      loading={awardBusy === ret.id}
                      disabled={sale.syncState !== 'synced'}
                    >
                      <CloudDownload className="h-3.5 w-3.5" /> {t('Avoir PDF')}
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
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
            {sale.note ? <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">{t('Note : {note}', { note: sale.note })}</p> : null}
          </Card>
        </div>
      </div>

      <PaymentModal open={paymentOpen} onClose={() => setPaymentOpen(false)} sale={sale} />
      {isOwner ? (
        <>
          <ReturnModal open={returnOpen} onClose={() => setReturnOpen(false)} sale={sale} onDone={() => undefined} />
          <CancelSaleModal open={cancelOpen} onClose={() => setCancelOpen(false)} sale={sale} onDone={() => undefined} />
        </>
      ) : null}
    </div>
  );
}

