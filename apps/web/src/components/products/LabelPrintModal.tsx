'use client';

import { useMemo, useState } from 'react';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { ProductDto } from '@gestion/shared';
import { barcodeSvgMarkup } from '@/lib/barcode';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { Alert } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Barcode } from './Barcode';

interface LabelItem {
  key: string;
  name: string;
  priceText: string;
  sku: string;
}

const MAX_LABELS = 120;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Étiquettes produit : nom, prix et code-barres du code produit, à imprimer en planche. */
export function LabelPrintModal({
  open,
  onClose,
  products,
}: {
  open: boolean;
  onClose: () => void;
  products: ProductDto[];
}) {
  const t = useT();
  const [selectedId, setSelectedId] = useState('');
  const [copies, setCopies] = useState('1');
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => products.find((product) => product.id === selectedId) ?? products[0] ?? null,
    [products, selectedId],
  );

  const onAdd = () => {
    setError(null);
    if (!selected) return;
    const count = Math.trunc(Number(copies));
    if (!Number.isFinite(count) || count < 1) {
      setError(t('Nombre de copies invalide.'));
      return;
    }
    if (labels.length + count > MAX_LABELS) {
      setError(t('Planche limitée à {n} étiquettes.', { n: MAX_LABELS }));
      return;
    }
    const priceText = formatAr(selected.price);
    const base = Date.now();
    setLabels((current) => [
      ...current,
      ...Array.from({ length: count }, (_, index) => ({
        key: `${base}-${index}-${Math.random().toString(36).slice(2, 7)}`,
        name: selected.name,
        priceText,
        sku: selected.sku,
      })),
    ]);
  };

  const onPrint = () => {
    setError(null);
    if (labels.length === 0) {
      setError(t('Ajoutez au moins une étiquette.'));
      return;
    }
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      setError(t('Fenêtre d’impression bloquée. Autorisez les fenêtres pop-up puis réessayez.'));
      return;
    }
    const cards = labels
      .map(
        (label) => `
        <div class="label">
          <div class="name">${escapeHtml(label.name)}</div>
          <div class="price">${escapeHtml(label.priceText)}</div>
          <div class="code">${barcodeSvgMarkup(label.sku)}</div>
          <div class="sku">${escapeHtml(label.sku)}</div>
        </div>`,
      )
      .join('');
    win.document.write(`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${escapeHtml(t('Étiquettes'))}</title>
<style>
  @page { size: A4; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; }
  .sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
  .label { border: 1px dashed #999; border-radius: 1.5mm; padding: 2mm; break-inside: avoid; text-align: center; }
  .name { font-size: 9pt; font-weight: 700; line-height: 1.15; max-height: 2.3em; overflow: hidden; }
  .price { font-size: 12pt; font-weight: 800; margin: 1mm 0; }
  .code svg { width: 100%; height: 10mm; display: block; margin: 0 auto; }
  .sku { font-size: 8pt; letter-spacing: 0.5px; }
</style>
</head>
<body><div class="sheet">${cards}</div></body>
</html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Étiquettes produit')}
      description={t('Choisissez un produit, le nombre de copies, puis imprimez la planche.')}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => setLabels([])} disabled={labels.length === 0}>
            <Trash2 className="h-4 w-4" /> {t('Vider')}
          </Button>
          <Button onClick={onPrint} disabled={labels.length === 0}>
            <Printer className="h-4 w-4" /> {t('Imprimer')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('Fermer')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {products.length === 0 ? (
          <Alert tone="info">{t('Aucun produit à étiqueter.')}</Alert>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_auto] sm:items-end">
            <Select
              label={t('Produit')}
              value={selected?.id ?? ''}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} — {product.sku}
                </option>
              ))}
            </Select>
            <Input
              label={t('Copies')}
              type="number"
              min={1}
              max={60}
              value={copies}
              onChange={(event) => setCopies(event.target.value)}
            />
            <Button variant="secondary" onClick={onAdd} disabled={!selected}>
              <Plus className="h-4 w-4" /> {t('Ajouter')}
            </Button>
          </div>
        )}

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <p className="mb-2 text-xs font-medium text-slate-500">
            {t('Planche d’étiquettes : {n} étiquette(s)', { n: labels.length })}
          </p>
          {labels.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              {t('La planche est vide. Ajoutez des étiquettes pour voir l’aperçu.')}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
              {labels.map((label) => (
                <div key={label.key} className="rounded-lg border border-dashed border-slate-300 bg-white p-2.5 text-center">
                  <p className="line-clamp-2 text-xs font-bold leading-tight text-slate-900">{label.name}</p>
                  <p className="my-1 text-sm font-extrabold text-slate-900">{label.priceText}</p>
                  <Barcode value={label.sku} height={40} className="h-9 w-full text-slate-900" />
                  <p className="mt-0.5 text-[10px] tracking-wide text-slate-600">{label.sku}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {t('Le code-barres reprend le code produit (Code 128). L’impression ouvre une nouvelle fenêtre au format A4, 3 étiquettes par ligne.')}
        </p>
      </div>
    </Modal>
  );
}
