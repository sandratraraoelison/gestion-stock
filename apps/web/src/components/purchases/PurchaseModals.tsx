'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PaymentMethod, ProductDto, PurchaseDto, SupplierDto } from '@gestion/shared';
import { purchasesApi, suppliersApi } from '@/lib/api/client';
import { paymentMethodLabel } from '@/lib/labels';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/settings/SettingsContext';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

const METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD'];

function toInt(value: string): number {
  if (value.trim() === '') return NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : NaN;
}

// ---------------------------------------------------------------------------
// Fournisseur
// ---------------------------------------------------------------------------

export function SupplierFormModal({
  open,
  onClose,
  supplier,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  supplier?: SupplierDto | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(supplier?.name ?? '');
    setPhone(supplier?.phone ?? '');
    setAddress(supplier?.address ?? '');
    setNote(supplier?.note ?? '');
  }, [open, supplier]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(t('Le nom du fournisseur est obligatoire.'));
      return;
    }
    setSaving(true);
    try {
      const payload = { name, phone: phone || null, address: address || null, note: note || null };
      if (supplier) {
        await suppliersApi.update(supplier.id, payload);
        toast.success(t('Fournisseur modifié.'));
      } else {
        await suppliersApi.create(payload);
        toast.success(t('Fournisseur ajouté.'));
      }
      onSaved();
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
      title={supplier ? t('Modifier le fournisseur') : t('Nouveau fournisseur')}
    >
      <form id="supplier-form" onSubmit={onSubmit} className="space-y-4">
        <Input label={t('Nom du fournisseur')} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex. Grossiste Analakely')} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('Téléphone')} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('Ex. 034 12 345 67')} />
          <Input label={t('Adresse')} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('Ex. Analakely')} />
        </div>
        <Textarea label={t('Note (optionnel)')} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="supplier-form" loading={saving}>
          {supplier ? t('Enregistrer le fournisseur') : t('Créer le fournisseur')}
        </Button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Nouvel achat (bon de réception)
// ---------------------------------------------------------------------------

interface PurchaseLineForm {
  productId: string;
  quantity: string;
  unitCost: string;
}

export function PurchaseFormModal({
  open,
  onClose,
  suppliers,
  products,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  suppliers: SupplierDto[];
  products: ProductDto[];
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { currencySymbol } = useSettings();
  const [supplierId, setSupplierId] = useState('');
  const [lines, setLines] = useState<PurchaseLineForm[]>([{ productId: '', quantity: '1', unitCost: '' }]);
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSupplierId(suppliers[0]?.id ?? '');
    setLines([{ productId: '', quantity: '1', unitCost: '' }]);
    setPaidAmount('');
    setPaymentMethod('CASH');
    setNote('');
  }, [open, suppliers]);

  const total = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const q = toInt(line.quantity);
        const c = toInt(line.unitCost);
        if (Number.isNaN(q) || Number.isNaN(c) || q <= 0 || c < 0) return sum;
        return sum + q * c;
      }, 0),
    [lines],
  );

  const setLine = (index: number, patch: Partial<PurchaseLineForm>) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));

  const onProductChange = (index: number, productId: string) => {
    const product = products.find((item) => item.id === productId);
    setLine(index, {
      productId,
      unitCost: lines[index]?.unitCost || (product?.costPrice !== null && product?.costPrice !== undefined ? String(product.costPrice) : ''),
    });
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!supplierId) return setError(t('Choisissez un fournisseur.'));
    const items = lines
      .filter((line) => line.productId)
      .map((line) => ({ productId: line.productId, quantity: toInt(line.quantity), unitCost: toInt(line.unitCost) }));
    if (items.length === 0) return setError(t('Choisissez au moins un article.'));
    if (items.some((item) => Number.isNaN(item.quantity) || item.quantity <= 0)) {
      return setError(t('Indiquez une quantité valide (entier positif ou zéro).'));
    }
    if (items.some((item) => Number.isNaN(item.unitCost) || item.unitCost < 0)) {
      return setError(t('Le prix d’achat est invalide.'));
    }
    const paid = paidAmount.trim() === '' ? 0 : toInt(paidAmount);
    if (Number.isNaN(paid) || paid < 0) return setError(t('Montant invalide.'));
    setSaving(true);
    try {
      await purchasesApi.create({
        supplierId,
        items,
        paidAmount: paid,
        paymentMethod,
        note: note.trim() || undefined,
      });
      toast.success(t('Achat enregistré : le stock est mis à jour.'));
      onSaved();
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
      title={t('Nouvel achat')}
      description={t('Bon de réception')}
      size="lg"
    >
      <form id="purchase-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t('Fournisseur')} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">{t('Choisissez un fournisseur.')}</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </Select>
          <Input label={t('Note (optionnel)')} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">{t('Articles reçus')}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setLines((current) => [...current, { productId: '', quantity: '1', unitCost: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> {t('Ajouter un article')}
            </Button>
          </div>
          {lines.map((line, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_76px_104px_32px] items-center gap-2">
              <Select value={line.productId} onChange={(e) => onProductChange(index, e.target.value)} aria-label={t('Sélectionner un produit')}>
                <option value="">{t('Sélectionner un produit')}</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                min={1}
                step={1}
                value={line.quantity}
                onChange={(e) => setLine(index, { quantity: e.target.value })}
                aria-label={t('Quantité')}
              />
              <Input
                type="number"
                min={0}
                step={1}
                value={line.unitCost}
                onChange={(e) => setLine(index, { unitCost: e.target.value })}
                prefix={currencySymbol}
                aria-label={t('Prix d’achat unitaire')}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                disabled={lines.length <= 1}
                aria-label={t('Supprimer l’article')}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{t('Total achat')}</span>
            <span className="font-semibold text-slate-900">{formatAr(total)}</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('Montant payé au fournisseur')}
            type="number"
            min={0}
            step={1}
            value={paidAmount}
            onChange={(e) => setPaidAmount(e.target.value)}
            prefix={currencySymbol}
            hint={t('Laissez vide si l’achat est à crédit.')}
          />
          <Select label={t('Mode de paiement')} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
            {METHODS.map((method) => (
              <option key={method} value={method}>
                {t(paymentMethodLabel(method))}
              </option>
            ))}
          </Select>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="purchase-form" loading={saving}>
          {t('Enregistrer l’achat')}
        </Button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Paiement fournisseur
// ---------------------------------------------------------------------------

export function PurchasePayModal({
  open,
  onClose,
  purchase,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  purchase: PurchaseDto | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { currencySymbol } = useSettings();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !purchase) return;
    setError(null);
    setAmount(String(purchase.remaining));
    setMethod('CASH');
    setNote('');
  }, [open, purchase]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!purchase) return;
    setError(null);
    const value = toInt(amount);
    if (Number.isNaN(value) || value <= 0) return setError(t('Montant invalide.'));
    setSaving(true);
    try {
      await purchasesApi.addPayment(purchase.id, { amount: value, method, note: note.trim() || undefined });
      toast.success(t('Paiement fournisseur enregistré.'));
      onSaved();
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
      title={t('Payer le fournisseur')}
      description={purchase ? `${purchase.number} · ${purchase.supplierName} · ${t('Reste à payer')} ${formatAr(purchase.remaining)}` : undefined}
    >
      <form id="purchase-pay-form" onSubmit={onSubmit} className="space-y-4">
        <Input label={t('Montant')} type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} prefix={currencySymbol} required />
        <Select label={t('Mode de paiement')} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {METHODS.map((item) => (
            <option key={item} value={item}>
              {t(paymentMethodLabel(item))}
            </option>
          ))}
        </Select>
        <Input label={t('Note (optionnel)')} value={note} onChange={(e) => setNote(e.target.value)} />
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="purchase-pay-form" loading={saving}>
          {t('Payer')}
        </Button>
      </div>
    </Modal>
  );
}
