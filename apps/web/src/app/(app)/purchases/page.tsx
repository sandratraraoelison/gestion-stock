'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Truck, Wallet } from 'lucide-react';
import { ProductDto, PurchaseDto, SupplierDto } from '@gestion/shared';
import { PurchaseFormModal, PurchasePayModal, SupplierFormModal } from '@/components/purchases/PurchaseModals';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';
import { useAuth } from '@/lib/auth/AuthContext';
import { purchasesApi, suppliersApi } from '@/lib/api/client';
import { formatAr, formatDateTime } from '@/lib/format';
import { paymentMethodLabel } from '@/lib/labels';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { listProducts } from '@/lib/offline/repository';

export default function PurchasesPage() {
  const t = useT();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const { data: products } = useLiveQuery<ProductDto[]>(() => listProducts());

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [purchases, setPurchases] = useState<PurchaseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [supplierModal, setSupplierModal] = useState<{ open: boolean; supplier: SupplierDto | null }>({ open: false, supplier: null });
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [payPurchase, setPayPurchase] = useState<PurchaseDto | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [nextSuppliers, nextPurchases] = await Promise.all([suppliersApi.list(), purchasesApi.list()]);
      setSuppliers(nextSuppliers);
      setPurchases(nextPurchases);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger les achats.'));
    } finally {
      setLoading(false);
    }
  }, [isOwner, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalDebt = useMemo(() => suppliers.reduce((sum, supplier) => sum + supplier.debt, 0), [suppliers]);

  if (!isOwner) {
    return (
      <div>
        <PageHeader title={t('Achats et fournisseurs')} description={t('Fournisseurs et bons de réception.')} />
        <Alert tone="info">{t('Réservé au patron.')}</Alert>
      </div>
    );
  }

  if (loading) return <LoadingBlock label={t('Chargement…')} />;

  return (
    <div>
      <PageHeader
        title={t('Achats et fournisseurs')}
        description={t('Fournisseurs et bons de réception.')}
        action={
          <>
            <Button variant="outline" onClick={() => setSupplierModal({ open: true, supplier: null })}>
              <Plus className="h-4 w-4" /> {t('Nouveau fournisseur')}
            </Button>
            <Button onClick={() => setPurchaseOpen(true)} disabled={suppliers.length === 0}>
              <Plus className="h-4 w-4" /> {t('Nouvel achat')}
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <StatCard
          label={t('Total des dettes fournisseurs')}
          value={formatAr(totalDebt)}
          hint={t('{n} fournisseur(s)', { n: suppliers.length })}
          icon={<Wallet className="h-5 w-5" />}
          tone={totalDebt > 0 ? 'amber' : 'brand'}
        />
        <StatCard
          label={t('Achats')}
          value={String(purchases.length)}
          hint={t('Bons de réception enregistrés')}
          icon={<Truck className="h-5 w-5" />}
          tone="brand"
        />
      </div>

      <Card className="mb-5">
        <SectionHeader
          title={t('Fournisseurs')}
          description={t('Ajoutez vos fournisseurs pour enregistrer les achats et les dettes.')}
        />
        {suppliers.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-5 w-5" />}
            title={t('Aucun fournisseur')}
            description={t('Ajoutez vos fournisseurs pour enregistrer les achats et les dettes.')}
            action={
              <Button onClick={() => setSupplierModal({ open: true, supplier: null })}>
                <Plus className="h-4 w-4" /> {t('Nouveau fournisseur')}
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {suppliers.map((supplier) => (
              <li key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{supplier.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[supplier.phone, supplier.address, supplier.note].filter(Boolean).join(' · ') || t('Aucun')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {supplier.debt > 0 ? (
                    <Badge tone="warning">
                      {t('Reste à payer')} {formatAr(supplier.debt)}
                    </Badge>
                  ) : (
                    <Badge tone="success">{t('À jour')}</Badge>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSupplierModal({ open: true, supplier })}
                    aria-label={t('Modifier le fournisseur')}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card padded={false}>
        <div className="px-5 pt-5">
          <SectionHeader title={t('Bon de réception')} description={t('Enregistrez un bon de réception pour faire entrer la marchandise en stock.')} />
        </div>
        {purchases.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState
              icon={<Truck className="h-5 w-5" />}
              title={t('Aucun achat pour le moment')}
              description={t('Enregistrez un bon de réception pour faire entrer la marchandise en stock.')}
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {purchases.map((purchase) => {
              const open = expanded === purchase.id;
              return (
                <li key={purchase.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{t('Achat {number}', { number: purchase.number })}</span>
                        {purchase.remaining > 0 ? (
                          <Badge tone="warning">
                            {t('Reste à payer')} {formatAr(purchase.remaining)}
                          </Badge>
                        ) : (
                          <Badge tone="success">{t('Payé')}</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(purchase.createdAt)} · {purchase.supplierName} · {formatAr(purchase.total)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {purchase.remaining > 0 ? (
                        <Button size="sm" onClick={() => setPayPurchase(purchase)}>
                          {t('Payer')}
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="sm" onClick={() => setExpanded(open ? null : purchase.id)}>
                        {t('Détail')} {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                  {open ? (
                    <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-slate-500">
                            <tr>
                              <th className="py-1.5 font-medium">{t('Produit')}</th>
                              <th className="py-1.5 text-right font-medium">{t('Quantité')}</th>
                              <th className="py-1.5 text-right font-medium">{t('Prix d’achat')}</th>
                              <th className="py-1.5 text-right font-medium">{t('Total')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70">
                            {purchase.items.map((item) => (
                              <tr key={item.id}>
                                <td className="py-1.5 text-slate-800">{item.productName}</td>
                                <td className="py-1.5 text-right text-slate-600">
                                  {item.quantity} {item.unit}
                                </td>
                                <td className="py-1.5 text-right text-slate-600">{formatAr(item.unitCost)}</td>
                                <td className="py-1.5 text-right font-medium text-slate-900">{formatAr(item.lineTotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {purchase.payments.length > 0 ? (
                        <div>
                          <p className="mb-1 text-xs font-semibold text-slate-700">{t('Paiements au fournisseur')}</p>
                          <ul className="space-y-1 text-xs text-slate-600">
                            {purchase.payments.map((payment) => (
                              <li key={payment.id} className="flex justify-between gap-2">
                                <span>
                                  {formatDateTime(payment.createdAt)} · {t(paymentMethodLabel(payment.method))}
                                </span>
                                <span className="font-medium text-slate-900">{formatAr(payment.amount)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {purchase.note ? <p className="text-xs text-slate-500">{t('Note : {note}', { note: purchase.note })}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <SupplierFormModal
        open={supplierModal.open}
        supplier={supplierModal.supplier}
        onClose={() => setSupplierModal({ open: false, supplier: null })}
        onSaved={() => void load()}
      />
      <PurchaseFormModal
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        suppliers={suppliers}
        products={products ?? []}
        onSaved={() => void load()}
      />
      <PurchasePayModal
        open={Boolean(payPurchase)}
        purchase={payPurchase}
        onClose={() => setPayPurchase(null)}
        onSaved={() => void load()}
      />
    </div>
  );
}
