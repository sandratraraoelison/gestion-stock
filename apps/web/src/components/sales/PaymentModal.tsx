'use client';

import { FormEvent, useEffect, useState } from 'react';
import { PaymentMethod, SaleDto } from '@gestion/shared';
import { computeRemaining } from '@gestion/shared';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/settings/SettingsContext';
import { addPaymentLocal } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Espèces' },
  { value: 'MOBILE_MONEY', label: 'Mobile money' },
  { value: 'CARD', label: 'Carte' },
];

/** Encaissement d'un paiement (partiel ou total) sur une vente à crédit. */
export function PaymentModal({ open, onClose, sale }: { open: boolean; onClose: () => void; sale: SaleDto | null }) {
  const remaining = sale ? computeRemaining(sale.total, sale.paidAmount) : 0;
  const t = useT();
  const { currencySymbol } = useSettings();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open || !sale) return;
    setAmount(String(remaining));
    setMethod('CASH');
    setError(null);
  }, [open, sale, remaining]);

  if (!sale) return null;

  const parsed = amount.trim() === '' ? NaN : Math.trunc(Number(amount));
  const after = Number.isFinite(parsed) ? Math.max(0, remaining - parsed) : remaining;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!Number.isFinite(parsed) || parsed <= 0) return setError(t('Indiquez un montant valide.'));
    if (parsed > remaining) return setError(t('Le montant dépasse le reste à payer ({amount}).', { amount: formatAr(remaining) }));
    setSaving(true);
    try {
      await addPaymentLocal(sale.id, parsed, method);
      scheduleSync();
      toast.success(t('Paiement enregistré.'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Paiement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Encaisser un paiement')}
      description={`${t('Vente {number}', { number: sale.number })}${sale.customerName ? ` · ${sale.customerName}` : ''}`}
      size="sm"
    >
      <form id="payment-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-sm">
          <div>
            <p className="text-slate-500">{t('Total')}</p>
            <p className="mt-0.5 font-semibold text-slate-900">{formatAr(sale.total)}</p>
          </div>
          <div>
            <p className="text-slate-500">{t('Reste à payer')}</p>
            <p className="mt-0.5 font-semibold text-red-700">{formatAr(remaining)}</p>
          </div>
        </div>
        <Input
          label={t('Montant reçu')}
          type="number"
          min={1}
          max={remaining}
          step={1}
          prefix={currencySymbol}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          autoFocus
          required
        />
        <Select label={t('Mode de paiement')} value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
          {METHODS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </Select>
        {Number.isFinite(parsed) && parsed > 0 && parsed <= remaining ? (
          <p className="text-sm text-slate-600">
            {t('Après ce paiement : reste {amount}', { amount: formatAr(after) })}
            {after === 0 ? t(' — la vente sera soldée.') : '.'}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setAmount(String(remaining))}>
            {t('Solde total')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAmount(String(Math.floor(remaining / 2)))} disabled={remaining < 2}>
            {t('Moitié')}
          </Button>
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="payment-form" loading={saving}>
          {t('Encaisser')}
        </Button>
      </div>
    </Modal>
  );
}
