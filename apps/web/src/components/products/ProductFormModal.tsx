'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ProductDto } from '@gestion/shared';
import { DEFAULT_UNIT, MAX_UNIT_LENGTH, PRODUCT_UNITS } from '@/lib/labels';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/settings/SettingsContext';
import { createProductLocal, updateProductLocal } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  product?: ProductDto | null;
}

interface FormState {
  name: string;
  sku: string;
  category: string;
  unit: string;
  price: string;
  costPrice: string;
  stockQty: string;
  lowStockThreshold: string;
}

function emptyForm(threshold: number): FormState {
  return {
    name: '',
    sku: '',
    category: '',
    unit: DEFAULT_UNIT,
    price: '',
    costPrice: '',
    stockQty: '0',
    lowStockThreshold: String(threshold),
  };
}

function toNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : NaN;
}

export function ProductFormModal({ open, onClose, product }: ProductFormModalProps) {
  const editing = Boolean(product);
  const t = useT();
  const { settings, currencySymbol } = useSettings();
  const [form, setForm] = useState<FormState>(() => emptyForm(settings.lowStockThreshold));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      product
        ? {
            name: product.name,
            sku: product.sku,
            category: product.category ?? '',
            unit: product.unit ?? DEFAULT_UNIT,
            price: String(product.price),
            costPrice: product.costPrice !== null ? String(product.costPrice) : '',
            stockQty: String(product.stockQty),
            lowStockThreshold: String(product.lowStockThreshold),
          }
        : emptyForm(settings.lowStockThreshold),
    );
  }, [open, product, settings.lowStockThreshold]);

  const set = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const price = toNumber(form.price);
    const costPrice = toNumber(form.costPrice);
    const stockQty = toNumber(form.stockQty);
    const threshold = toNumber(form.lowStockThreshold);
    if (price === null || Number.isNaN(price)) return setError(t('Indiquez un prix de vente valide.'));
    if (costPrice !== null && Number.isNaN(costPrice)) return setError(t('Le prix d’achat est invalide.'));
    if (!form.unit.trim()) return setError(t('Indiquez une unité (pièce, kg, sac…).'));
    if (form.unit.trim().length > MAX_UNIT_LENGTH) return setError(t('L’unité ne doit pas dépasser {n} caractères.', { n: MAX_UNIT_LENGTH }));
    setSaving(true);
    try {
      if (product) {
        await updateProductLocal(product.id, {
          name: form.name,
          sku: form.sku,
          category: form.category || null,
          unit: form.unit,
          price,
          costPrice,
          lowStockThreshold: threshold ?? settings.lowStockThreshold,
        });
      } else {
        await createProductLocal({
          name: form.name,
          sku: form.sku,
          category: form.category || null,
          unit: form.unit,
          price,
          costPrice,
          stockQty: stockQty ?? 0,
          lowStockThreshold: threshold ?? settings.lowStockThreshold,
        });
      }
      scheduleSync();
      toast.success(product ? t('Produit modifié.') : t('Produit ajouté.'));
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
      title={editing ? t('Modifier le produit') : t('Nouveau produit')}
      description={editing ? t('La modification est enregistrée localement puis synchronisée.') : t('Le produit sera disponible immédiatement, même hors ligne.')}
    >
      <form id="product-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('Nom du produit')} value={form.name} onChange={set('name')} placeholder={t('Ex. Riz Makalioka 5 kg')} required wrapperClassName="sm:col-span-2" />
          <Input label={t('Code (SKU)')} value={form.sku} onChange={set('sku')} placeholder={t('Ex. RIZ-5K')} required />
          <Input label={t('Catégorie')} value={form.category} onChange={set('category')} placeholder={t('Ex. Épicerie')} />
          <Input
            label={t('Unité')}
            value={form.unit}
            onChange={set('unit')}
            placeholder={t('Ex. sac, kg, pièce')}
            list="product-unit-options"
            maxLength={MAX_UNIT_LENGTH}
            hint={t('Unité de vente et de stock (texte libre).')}
            required
          />
          <Input label={t('Prix de vente')} type="number" min={0} step={1} value={form.price} onChange={set('price')} prefix={currencySymbol} required />
          <Input label={t('Prix d’achat (optionnel)')} type="number" min={0} step={1} value={form.costPrice} onChange={set('costPrice')} prefix={currencySymbol} />
          {!editing ? (
            <Input label={t('Stock initial')} type="number" min={0} step={1} value={form.stockQty} onChange={set('stockQty')} hint={t('Crée une entrée de stock.')} />
          ) : null}
          <Input
            label={t('Seuil de stock bas')}
            type="number"
            min={0}
            step={1}
            value={form.lowStockThreshold}
            onChange={set('lowStockThreshold')}
            hint={t('Alerte quand le stock atteint ce niveau.')}
          />
          <datalist id="product-unit-options">
            {PRODUCT_UNITS.map((unit) => (
              <option key={unit} value={unit} />
            ))}
          </datalist>
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="product-form" loading={saving}>
          {editing ? t('Enregistrer') : t('Créer le produit')}
        </Button>
      </div>
    </Modal>
  );
}
