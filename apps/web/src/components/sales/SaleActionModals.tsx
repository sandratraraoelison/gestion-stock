'use client';

import { FormEvent, useEffect, useState } from 'react';
import { SaleDto } from '@gestion/shared';
import { salesApi } from '@/lib/api/client';
import { syncEngine } from '@/lib/offline/sync';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

/** Retour partiel ou total : crée un avoir et remet les articles en stock. */
export function ReturnModal({
  open,
  onClose,
  sale,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  sale: SaleDto;
  onDone: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuantities({});
    setReason('');
    setRestock(true);
    setError(null);
  }, [open]);

  const lines = sale.items
    .map((item) => ({ item, remaining: item.quantity - (item.returnedQty ?? 0) }))
    .filter((entry) => entry.remaining > 0);

  const total = lines.reduce((sum, { item }) => {
    const raw = quantities[item.id];
    const qty = raw && raw.trim() !== '' ? Math.trunc(Number(raw)) : 0;
    if (!Number.isFinite(qty) || qty <= 0) return sum;
    return sum + Math.min(qty, item.quantity - (item.returnedQty ?? 0)) * item.unitPrice;
  }, 0);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const items = lines
      .map(({ item, remaining }) => {
        const raw = quantities[item.id];
        const qty = raw && raw.trim() !== '' ? Math.trunc(Number(raw)) : 0;
        return { saleItemId: item.id, quantity: qty, remaining };
      })
      .filter((entry) => Number.isFinite(entry.quantity) && entry.quantity > 0);
    if (items.length === 0) {
      setError(t('Indiquez au moins une quantité à retourner.'));
      return;
    }
    if (items.some((entry) => entry.quantity > entry.remaining)) {
      setError(t('Quantité retournée trop élevée.'));
      return;
    }
    setSaving(true);
    try {
      const result = await salesApi.createReturn(sale.id, {
        items: items.map(({ saleItemId, quantity }) => ({ saleItemId, quantity })),
        reason: reason.trim() || undefined,
        restock,
      });
      const created = result.returns?.[result.returns.length - 1];
      await syncEngine.sync({ full: true }).catch(() => undefined);
      toast.success(created ? t('Retour enregistré. Avoir {number} créé.', { number: created.number }) : t('Retour enregistré.'));
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Retour d’articles')}
      description={t('Le montant retourné est crédité au compte du client (dette diminuée, puis avoir).')}
      size="lg"
    >
      <form id="return-form" onSubmit={onSubmit} className="space-y-4">
        {lines.length === 0 ? (
          <Alert tone="info">{t('Aucun article à retourner sur cette vente.')}</Alert>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {lines.map(({ item, remaining }) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{item.productName}</p>
                  <p className="text-xs text-slate-500">
                    {formatAr(item.unitPrice)} · {t('Quantité maximale : {n}', { n: remaining })}
                  </p>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={remaining}
                  step={1}
                  value={quantities[item.id] ?? ''}
                  onChange={(event) => setQuantities((current) => ({ ...current, [item.id]: event.target.value }))}
                  placeholder="0"
                  wrapperClassName="w-24 shrink-0"
                  className="text-right"
                  aria-label={t('Quantité à retourner')}
                />
              </li>
            ))}
          </ul>
        )}

        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{t('Montant retourné')}</span>
            <span className="font-semibold text-slate-900">{formatAr(total)}</span>
          </div>
        </div>

        <Input label={t('Motif (optionnel)')} value={reason} onChange={(event) => setReason(event.target.value)} />

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={restock} onChange={(event) => setRestock(event.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          {t('Remettre les articles en stock')}
        </label>

        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="return-form" loading={saving} disabled={lines.length === 0}>
          {t('Créer l’avoir')}
        </Button>
      </div>
    </Modal>
  );
}

/** Annule toute la vente : articles remis en stock, crédit effacé. */
export function CancelSaleModal({
  open,
  onClose,
  sale,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  sale: SaleDto;
  onDone: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setError(null);
  }, [open]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await salesApi.cancel(sale.id, reason.trim() || undefined);
      await syncEngine.sync({ full: true }).catch(() => undefined);
      toast.success(t('Vente annulée.'));
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('Annuler cette vente ?')}>
      <form id="cancel-sale-form" onSubmit={onSubmit} className="space-y-4">
        <Alert tone="warning">
          {t('La vente passe en « Annulée », les articles retournent en stock et le crédit du client est effacé. L’argent déjà encaissé est à rendre au client.')}
        </Alert>
        <Input label={t('Motif (optionnel)')} value={reason} onChange={(event) => setReason(event.target.value)} />
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="cancel-sale-form" variant="danger" loading={saving}>
          {t('Confirmer l’annulation')}
        </Button>
      </div>
    </Modal>
  );
}
