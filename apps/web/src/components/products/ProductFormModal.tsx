'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ProductDto } from '@gestion/shared';
import { DEFAULT_UNIT, MAX_UNIT_LENGTH, PRODUCT_UNITS } from '@/lib/labels';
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

const EMPTY: FormState = {
  name: '',
  sku: '',
  category: '',
  unit: DEFAULT_UNIT,
  price: '',
  costPrice: '',
  stockQty: '0',
  lowStockThreshold: '5',
};

function toNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : NaN;
}

export function ProductFormModal({ open, onClose, product }: ProductFormModalProps) {
  const editing = Boolean(product);
  const [form, setForm] = useState<FormState>(EMPTY);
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
        : EMPTY,
    );
  }, [open, product]);

  const set = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const price = toNumber(form.price);
    const costPrice = toNumber(form.costPrice);
    const stockQty = toNumber(form.stockQty);
    const threshold = toNumber(form.lowStockThreshold);
    if (price === null || Number.isNaN(price)) return setError('Indiquez un prix de vente valide.');
    if (costPrice !== null && Number.isNaN(costPrice)) return setError('Le prix d’achat est invalide.');
    if (!form.unit.trim()) return setError('Indiquez une unité (pièce, kg, sac…).');
    if (form.unit.trim().length > MAX_UNIT_LENGTH) return setError(`L’unité ne doit pas dépasser ${MAX_UNIT_LENGTH} caractères.`);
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
          lowStockThreshold: threshold ?? 5,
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
          lowStockThreshold: threshold ?? 5,
        });
      }
      scheduleSync();
      toast.success(product ? 'Produit modifié.' : 'Produit ajouté.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Modifier le produit' : 'Nouveau produit'}
      description={editing ? 'La modification est enregistrée localement puis synchronisée.' : 'Le produit sera disponible immédiatement, même hors ligne.'}
    >
      <form id="product-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Nom du produit" value={form.name} onChange={set('name')} placeholder="Ex. Riz Makalioka 5 kg" required wrapperClassName="sm:col-span-2" />
          <Input label="Code (SKU)" value={form.sku} onChange={set('sku')} placeholder="Ex. RIZ-5K" required />
          <Input label="Catégorie" value={form.category} onChange={set('category')} placeholder="Ex. Épicerie" />
          <Input
            label="Unité"
            value={form.unit}
            onChange={set('unit')}
            placeholder="Ex. sac, kg, pièce"
            list="product-unit-options"
            maxLength={MAX_UNIT_LENGTH}
            hint="Unité de vente et de stock (texte libre)."
            required
          />
          <Input label="Prix de vente" type="number" min={0} step={1} value={form.price} onChange={set('price')} prefix="Ar" required />
          <Input label="Prix d’achat (optionnel)" type="number" min={0} step={1} value={form.costPrice} onChange={set('costPrice')} prefix="Ar" />
          {!editing ? (
            <Input label="Stock initial" type="number" min={0} step={1} value={form.stockQty} onChange={set('stockQty')} hint="Crée une entrée de stock." />
          ) : null}
          <Input
            label="Seuil de stock bas"
            type="number"
            min={0}
            step={1}
            value={form.lowStockThreshold}
            onChange={set('lowStockThreshold')}
            hint="Alerte quand le stock atteint ce niveau."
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
          Annuler
        </Button>
        <Button type="submit" form="product-form" loading={saving}>
          {editing ? 'Enregistrer' : 'Créer le produit'}
        </Button>
      </div>
    </Modal>
  );
}
