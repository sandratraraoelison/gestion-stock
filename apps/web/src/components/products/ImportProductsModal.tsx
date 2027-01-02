'use client';

import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { ProductImportResultDto } from '@gestion/shared';
import { productsApi } from '@/lib/api/client';
import { syncEngine } from '@/lib/offline/sync';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

interface ImportRow {
  name: string;
  sku: string;
  category: string | null;
  unit: string | null;
  price: number;
  costPrice: number | null;
  stockQty: number;
  lowStockThreshold?: number;
  line: number;
}

const TEMPLATE = [
  'nom;code;categorie;unite;prix;prix_achat;stock;seuil',
  'Riz Makalioka 5 kg;RIZ-5K;Épicerie;sac;18500;15000;20;5',
  'Savon de ménage;SAV-MEN;Hygiène;pièce;2500;1900;40;10',
].join('\r\n');

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function parseNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(/[^0-9.,-]/g, '').replace(',', '.');
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.trunc(value) : NaN;
}

const HEADER_ALIASES: Record<string, string> = {
  nom: 'name',
  name: 'name',
  produit: 'name',
  product: 'name',
  libelle: 'name',
  code: 'sku',
  sku: 'sku',
  reference: 'sku',
  ref: 'sku',
  categorie: 'category',
  category: 'category',
  unite: 'unit',
  unit: 'unit',
  prix: 'price',
  price: 'price',
  'prix de vente': 'price',
  prix_vente: 'price',
  'prix achat': 'costPrice',
  prix_achat: 'costPrice',
  cout: 'costPrice',
  cost: 'costPrice',
  costprice: 'costPrice',
  stock: 'stockQty',
  stockqty: 'stockQty',
  quantite: 'stockQty',
  'stock initial': 'stockQty',
  stock_initial: 'stockQty',
  seuil: 'lowStockThreshold',
  'seuil de stock': 'lowStockThreshold',
  lowstockthreshold: 'lowStockThreshold',
  low_stock_threshold: 'lowStockThreshold',
};

export function parseProductsCsv(text: string): { rows: ImportRow[]; errors: string[] } {
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return { rows: [], errors: ['Le fichier est vide.'] };

  const headerLine = lines[0];
  const delimiter = (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const firstCells = splitCsvLine(headerLine, delimiter).map(normalizeHeader);
  const hasHeader = firstCells.some((cell) => cell === 'nom' || cell === 'name' || cell === 'code' || cell === 'sku');
  const columns = hasHeader
    ? firstCells.map((cell) => HEADER_ALIASES[cell] ?? '')
    : ['name', 'sku', 'category', 'unit', 'price', 'costPrice', 'stockQty', 'lowStockThreshold'];

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const startLine = hasHeader ? 2 : 1;

  dataLines.forEach((line, index) => {
    const lineNumber = startLine + index;
    const cells = splitCsvLine(line, delimiter);
    const record: Record<string, string> = {};
    columns.forEach((key, columnIndex) => {
      if (key) record[key] = cells[columnIndex] ?? '';
    });
    const name = (record.name ?? '').trim();
    const sku = (record.sku ?? '').trim();
    if (!name || !sku) {
      errors.push(`Ligne ${lineNumber} : nom ou code (SKU) manquant.`);
      return;
    }
    const price = parseNumber(record.price ?? '');
    if (price === null || Number.isNaN(price) || price < 0) {
      errors.push(`Ligne ${lineNumber} (${sku}) : prix de vente invalide.`);
      return;
    }
    const costPrice = record.costPrice ? parseNumber(record.costPrice) : null;
    if (costPrice !== null && (Number.isNaN(costPrice) || costPrice < 0)) {
      errors.push(`Ligne ${lineNumber} (${sku}) : prix d’achat invalide.`);
      return;
    }
    const stock = record.stockQty ? parseNumber(record.stockQty) : 0;
    if (stock === null || Number.isNaN(stock) || stock < 0) {
      errors.push(`Ligne ${lineNumber} (${sku}) : stock initial invalide.`);
      return;
    }
    const threshold = record.lowStockThreshold ? parseNumber(record.lowStockThreshold) : null;
    if (threshold !== null && (Number.isNaN(threshold) || threshold < 0)) {
      errors.push(`Ligne ${lineNumber} (${sku}) : seuil de stock bas invalide.`);
      return;
    }
    rows.push({
      name,
      sku,
      category: record.category?.trim() || null,
      unit: record.unit?.trim() || null,
      price,
      costPrice,
      stockQty: stock,
      lowStockThreshold: threshold ?? undefined,
      line: lineNumber,
    });
  });

  return { rows, errors };
}

const MAX_IMPORT_ROWS = 5000;

export function ImportProductsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ProductImportResultDto | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const preview = useMemo(() => rows.slice(0, 8), [rows]);

  const reset = () => {
    setRows([]);
    setErrors([]);
    setFileName('');
    setParseError(null);
    setResult(null);
    setApiError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    reset();
    setFileName(file.name);
    if (file.size > 10 * 1024 * 1024) {
      setParseError(t('Fichier trop volumineux (10 Mo maximum).'));
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseProductsCsv(text);
      setRows(parsed.rows);
      setErrors(parsed.errors);
      if (parsed.rows.length > MAX_IMPORT_ROWS) {
        setParseError(t('Import limité à {n} produits à la fois.', { n: MAX_IMPORT_ROWS }));
      } else if (parsed.rows.length === 0 && parsed.errors.length === 0) {
        setParseError(t('Aucun produit trouvé dans le fichier.'));
      }
    } catch {
      setParseError(t('Le fichier n’a pas pu être lu.'));
    }
  };

  const onTemplate = () => {
    const blob = new Blob([`\uFEFF${TEMPLATE}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modele-produits-duka.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const onSubmit = async () => {
    if (rows.length === 0) return;
    setSaving(true);
    setApiError(null);
    try {
      const response = await productsApi.importRows(
        rows.map(({ name, sku, category, unit, price, costPrice, stockQty, lowStockThreshold }) => ({
          name,
          sku,
          category,
          unit,
          price,
          costPrice,
          stockQty,
          lowStockThreshold,
        })),
      );
      setResult(response);
      await syncEngine.sync({ full: true }).catch(() => undefined);
      toast.success(t('{n} produit(s) importé(s).', { n: response.created }));
    } catch (err) {
      setApiError(err instanceof Error ? err.message : t('Import impossible.'));
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t('Importer des produits (CSV)')}
      description={t('Colonnes : nom, code, catégorie, unité, prix, prix d’achat, stock, seuil. Le séparateur ; ou , est accepté.')}
      size="lg"
      footer={
        result ? (
          <Button onClick={close}>{t('Fermer')}</Button>
        ) : (
          <>
            <Button variant="outline" onClick={close} disabled={saving}>
              {t('Annuler')}
            </Button>
            <Button onClick={onSubmit} loading={saving} disabled={rows.length === 0}>
              <Upload className="h-4 w-4" /> {t('Importer {n} produit(s)', { n: rows.length })}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {result ? (
          <>
            <Alert tone={result.errors.length > 0 ? 'warning' : 'success'}>
              {t('{n} produit(s) importé(s).', { n: result.created })}
              {result.skipped.length > 0 ? ` ${t('{n} code(s) déjà existant(s) ignoré(s) : {list}', { n: result.skipped.length, list: result.skipped.slice(0, 8).join(', ') + (result.skipped.length > 8 ? '…' : '') })}` : ''}
              {result.errors.length > 0 ? ` ${t('{n} ligne(s) en erreur.', { n: result.errors.length })}` : ''}
            </Alert>
            {result.errors.length > 0 ? (
              <ul className="list-inside list-disc space-y-1 text-xs text-red-700">
                {result.errors.slice(0, 10).map((error, index) => (
                  <li key={index}>
                    {t('Ligne {line} : {message}', { line: error.line, message: error.message })}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={onFile}
                className="sr-only"
                id="product-csv-file"
              />
              <Button variant="outline" onClick={() => inputRef.current?.click()}>
                <FileSpreadsheet className="h-4 w-4" /> {t('Choisir un fichier CSV')}
              </Button>
              <Button variant="ghost" onClick={onTemplate}>
                <Download className="h-4 w-4" /> {t('Télécharger un modèle CSV')}
              </Button>
              {fileName ? <span className="text-xs text-slate-500">{fileName}</span> : null}
            </div>

            {parseError ? <Alert tone="error">{parseError}</Alert> : null}
            {errors.length > 0 ? (
              <Alert tone="warning">
                <ul className="list-inside list-disc space-y-0.5 text-xs">
                  {errors.slice(0, 10).map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                  {errors.length > 10 ? <li>{t('… et {n} autre(s).', { n: errors.length - 10 })}</li> : null}
                </ul>
              </Alert>
            ) : null}

            {rows.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">{t('{n} produit(s) prêt(s) à importer', { n: rows.length })}</p>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">{t('Produit')}</th>
                        <th className="px-3 py-2 font-medium">{t('Code')}</th>
                        <th className="px-3 py-2 text-right font-medium">{t('Prix')}</th>
                        <th className="px-3 py-2 text-right font-medium">{t('Stock')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.map((row) => (
                        <tr key={`${row.line}-${row.sku}`}>
                          <td className="px-3 py-1.5 text-slate-800">{row.name}</td>
                          <td className="px-3 py-1.5 text-slate-500">{row.sku}</td>
                          <td className="px-3 py-1.5 text-right text-slate-700">{formatAr(row.price)}</td>
                          <td className="px-3 py-1.5 text-right text-slate-600">{row.stockQty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length > preview.length ? (
                  <p className="mt-1 text-xs text-slate-500">{t('Aperçu des 8 premiers produits.')}</p>
                ) : null}
              </div>
            ) : null}

            {apiError ? <Alert tone="error">{apiError}</Alert> : null}
            <p className="text-xs text-slate-500">
              {t('Les codes (SKU) déjà présents dans la boutique sont ignorés. Le stock initial de chaque produit est enregistré comme entrée de stock.')}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
