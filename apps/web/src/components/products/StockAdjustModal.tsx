'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ProductDto } from '@gestion/shared';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { adjustStockLocal } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

/** Ajustement d'inventaire : on saisit la quantité réelle, le delta est calculé. */
export function StockAdjustModal({ open, onClose, product }: { open: boolean; onClose: () => void; product: ProductDto | null }) {
  const t = useT();
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open || !product) return;
    setQuantity(String(product.stockQty));
    setReason('Inventaire');
    setError(null);
  }, [open, product]);

  if (!product) return null;

  const parsed = quantity.trim() === '' ? NaN : Math.trunc(Number(quantity));
  const delta = Number.isFinite(parsed) ? parsed - product.stockQty : 0;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!Number.isFinite(parsed) || parsed < 0) return setError(t('Indiquez une quantité valide (entier positif ou zéro).'));
    setSaving(true);
    try {
      await adjustStockLocal(product.id, parsed, reason.trim() || null);
      scheduleSync();
      toast.success(t('Stock ajusté.'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Ajustement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Ajuster le stock')}
      description={`${product.name} · ${formatAr(product.price)} / ${product.unit}`}
      size="sm"
    >
      <form id="stock-form" onSubmit={onSubmit} className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <span className="text-slate-500">{t('Stock actuel')}</span>
          <span className="font-semibold text-slate-900">
            {product.stockQty} {product.unit}
          </span>
        </div>
        <Input
          label={t('Quantité réelle en stock ({unit})', { unit: product.unit })}
          type="number"
          min={0}
          step={1}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          autoFocus
          required
        />
        <Input label={t('Motif')} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('Inventaire, casse, réception…')} />
        {delta !== 0 && Number.isFinite(parsed) ? (
          <p className={`text-sm font-medium ${delta > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {delta > 0
              ? `${t('Entrée de +{n} {unit}', { n: delta, unit: product.unit })} ${t('sur le stock.')}`
              : `${t('Sortie de {n} {unit}', { n: delta, unit: product.unit })} ${t('sur le stock.')}`}
          </p>
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="stock-form" loading={saving} disabled={delta === 0 || !Number.isFinite(parsed)}>
          {t('Valider l’ajustement')}
        </Button>
      </div>
    </Modal>
  );
}
