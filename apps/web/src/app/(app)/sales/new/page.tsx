'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Minus, Plus, ScanLine, Search, ShoppingCart, Trash2, WifiOff } from 'lucide-react';
import { CustomerDto, PaymentMethod, ProductDto } from '@gestion/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BarcodeScannerModal } from '@/components/products/BarcodeScannerModal';
import { Card, PageHeader } from '@/components/ui/Card';
import { Alert, LoadingBlock } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { Input, Select } from '@/components/ui/Input';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { useAuth } from '@/lib/auth/AuthContext';
import { addToCart, CartLine, cartItemCount, cartTotal, removeLine, setLineQuantity, toSaleLines } from '@/lib/domain/cart';
import { vatFromGross } from '@/lib/domain/vat';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { showNotification } from '@/lib/notifications';
import { useSettings } from '@/lib/settings/SettingsContext';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { createSaleLocal, listCustomers, listProducts } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Espèces' },
  { value: 'MOBILE_MONEY', label: 'Mobile money' },
  { value: 'CARD', label: 'Carte' },
];

interface LastSale {
  id: string;
  number: string;
  total: number;
  remaining: number;
}

export default function NewSalePage() {
  const { user } = useAuth();
  const sync = useSyncState();
  const toast = useToast();
  const t = useT();
  const { currencySymbol, settings } = useSettings();
  const { data: products, loading: loadingProducts } = useLiveQuery<ProductDto[]>(() => listProducts());
  const { data: customers } = useLiveQuery<CustomerDto[]>(() => listCustomers());

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [paidInput, setPaidInput] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSale, setLastSale] = useState<LastSale | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const total = cartTotal(lines);
  const count = cartItemCount(lines);

  // Par défaut, le montant payé suit le total tant que le vendeur n'y touche pas.
  useEffect(() => {
    if (!paidTouched) setPaidInput(total > 0 ? String(total) : '');
  }, [total, paidTouched]);

  const paidValue = paidInput.trim() === '' ? 0 : Number(paidInput);
  const paidAmount = Number.isFinite(paidValue) ? Math.trunc(paidValue) : NaN;
  const remaining = Number.isFinite(paidAmount) ? Math.max(0, total - paidAmount) : total;

  const filteredProducts = useMemo(() => {
    const list = products ?? [];
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return list;
    return list.filter((product) => product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query));
  }, [products, deferredSearch]);

  // Grand catalogue : pagination côté écran pour rester fluide.
  const pager = usePagination(filteredProducts, { resetKey: deferredSearch });

  const customer = customerId ? (customers ?? []).find((item) => item.id === customerId) : null;

  const addProduct = (product: ProductDto) => {
    setLastSale(null);
    setError(null);
    setLines((current) =>
      addToCart(current, {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        unitPrice: product.price,
        quantity: 0,
        stockQty: product.stockQty,
      }),
    );
  };

  /** Code lu au scanner : retrouve le produit par son code, puis l'ajoute au panier. */
  const onScan = (raw: string) => {
    setScanOpen(false);
    const code = raw.trim().toLowerCase();
    const list = products ?? [];
    const product =
      list.find((item) => item.sku.toLowerCase() === code) ??
      list.find((item) => item.sku.toLowerCase().includes(code) || item.name.toLowerCase().includes(code));
    if (!product) {
      toast.error(t('Aucun produit ne correspond au code {code}.', { code: raw.trim() }));
      return;
    }
    if (product.stockQty <= 0) {
      toast.error(t('{name} est en rupture de stock.', { name: product.name }));
      return;
    }
    addProduct(product);
    toast.success(t('{name} ajouté au panier.', { name: product.name }));
  };

  const changeQuantity = (productId: string, quantity: number) => {
    setLines((current) => setLineQuantity(current, productId, quantity));
  };

  const reset = () => {
    setLines([]);
    setCustomerId('');
    setPaidTouched(false);
    setPaidInput('');
    setMethod('CASH');
    setSearch('');
  };

  const onSubmit = async () => {
    if (!user) return;
    setError(null);
    if (lines.length === 0) return setError(t('Ajoutez au moins un produit au panier.'));
    if (!Number.isFinite(paidAmount) || paidAmount < 0) return setError(t('Le montant payé est invalide.'));
    if (paidAmount > total) return setError(t('Le montant payé dépasse le total de la vente.'));
    if (paidAmount < total && !customerId) return setError(t('Choisissez un client pour une vente à crédit.'));

    setSubmitting(true);
    try {
      const sale = await createSaleLocal(
        {
          customerId: customerId || null,
          items: toSaleLines(lines),
          paidAmount,
          paymentMethod: method,
          note: null,
          vatRate: settings.vatEnabled ? settings.vatRate : null,
        },
        { id: user.id, name: user.name },
      );
      scheduleSync();
      setLastSale({ id: sale.id, number: sale.number, total: sale.total, remaining: sale.total - sale.paidAmount });
      toast.success(t('Vente {number} enregistrée.', { number: sale.number }));
      if (settings.notifications) {
        void showNotification(t('Vente enregistrée'), `${sale.number} — ${formatAr(sale.total)}`);
        const catalog = products ?? [];
        for (const line of lines) {
          const product = catalog.find((item) => item.id === line.productId);
          if (!product) continue;
          const remainingStock = product.stockQty - line.quantity;
          if (remainingStock <= product.lowStockThreshold) {
            void showNotification(
              t('Stock bas : {name}', { name: product.name }),
              t('Il reste {qty} {unit}.', { qty: Math.max(0, remainingStock), unit: product.unit }),
            );
          }
        }
      }
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('La vente n’a pas pu être enregistrée.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Raccourci clavier : Entrée valide la vente si le panier n'est pas vide.
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      if (lines.length === 0 || submitting) return;
      event.preventDefault();
      void onSubmitRef.current();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lines.length, submitting]);

  if (loadingProducts) return <LoadingBlock label={t('Ouverture de la caisse…')} />;

  return (
    <div>
      <PageHeader title={t('Nouvelle vente')} description={t('Choisissez les produits, encaissez, c’est enregistré.')} />

      {lastSale ? (
        <div className="mb-5">
          <Alert tone="success">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {t('Vente {number} enregistrée — {total}', { number: lastSale.number, total: formatAr(lastSale.total) })}
                  {lastSale.remaining > 0 ? t(', reste à crédit {amount}', { amount: formatAr(lastSale.remaining) }) : ''}.
                  {!sync.online ? t(' Elle sera synchronisée au retour du réseau.') : ''}
                </span>
              </span>
              <Link href={`/sales/${lastSale.id}`} className="font-semibold underline underline-offset-2">
                {t('Voir la vente')}
              </Link>
            </div>
          </Alert>
        </div>
      ) : null}

      {!sync.online ? (
        <div className="mb-5">
          <Alert tone="warning">
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4" /> {t('Mode hors ligne : la vente sera enregistrée sur cet appareil et envoyée plus tard.')}
            </span>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Catalogue */}
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder={t('Rechercher un produit…')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9"
                aria-label={t('Rechercher un produit')}
              />
            </div>
            <Button variant="outline" onClick={() => setScanOpen(true)}>
              <ScanLine className="h-4 w-4" /> {t('Scanner')}
            </Button>
            <PageSizeSelect value={pager.pageSize} onChange={pager.setPageSize} total={pager.total} />
          </div>

          {filteredProducts.length === 0 ? (
            <Card className="py-10 text-center text-sm text-slate-500">
              {search ? t('Aucun produit ne correspond à cette recherche.') : t('Aucun produit. Ajoutez-en depuis la page Produits.')}
            </Card>
          ) : (
            <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {pager.pageItems.map((product) => {
                const inCart = lines.find((line) => line.productId === product.id)?.quantity ?? 0;
                const outOfStock = product.stockQty <= 0;
                const maxedOut = inCart >= product.stockQty;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProduct(product)}
                    disabled={outOfStock || maxedOut}
                    className={`relative flex flex-col rounded-xl border bg-white p-3.5 text-left transition-all ${
                      outOfStock || maxedOut
                        ? 'cursor-not-allowed border-slate-200 opacity-55'
                        : 'border-slate-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md'
                    }`}
                  >
                    {inCart > 0 ? (
                      <span className="absolute right-2 top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">
                        {inCart}
                      </span>
                    ) : null}
                    <span className="line-clamp-2 min-h-10 text-sm font-semibold leading-snug text-slate-900">{product.name}</span>
                    <span className="mt-2 text-sm font-bold text-brand-700">{formatAr(product.price)}</span>
                    <span className="text-[11px] text-slate-500">/ {product.unit}</span>
                    <span className={`mt-1 text-xs ${outOfStock ? 'font-medium text-red-600' : maxedOut ? 'text-amber-700' : 'text-slate-500'}`}>
                      {outOfStock
                        ? t('Rupture de stock')
                        : maxedOut
                          ? t('Stock maximum atteint')
                          : t('Stock : {qty} {unit}', { qty: product.stockQty, unit: product.unit })}
                    </span>
                  </button>
                );
              })}
            </div>
            <Pagination
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              from={pager.from}
              to={pager.to}
              totalPages={pager.totalPages}
              onPageChange={pager.setPage}
            />
            </>
          )}
        </div>

        {/* Panier */}
        <Card className="h-fit lg:sticky lg:top-24">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ShoppingCart className="h-4 w-4 text-brand-600" /> {t('Panier')}
            </h2>
            {count > 0 ? <Badge tone="brand">{t('{n} article(s)', { n: count })}</Badge> : null}
          </div>

          {lines.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              {t('Touchez un produit pour l’ajouter au panier.')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lines.map((line) => (
                <li key={line.productId} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{line.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatAr(line.unitPrice)} / {line.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLines((current) => removeLine(current, line.productId))}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      aria-label={t('Retirer {name}', { name: line.name })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.productId, line.quantity - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label={t('Diminuer la quantité')}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-12 text-center text-sm font-semibold text-slate-900">
                        {line.quantity} <span className="text-xs font-normal text-slate-500">{line.unit}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.productId, line.quantity + 1)}
                        disabled={line.quantity >= line.stockQty}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={t('Augmenter la quantité')}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-slate-900">{formatAr(line.quantity * line.unitPrice)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <Select
              label={t('Client')}
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              hint={
                remaining > 0 && !customerId
                  ? t('Un client est obligatoire pour vendre à crédit.')
                  : customer && customer.creditBalance > 0
                    ? t('Crédit actuel : {amount}', { amount: formatAr(customer.creditBalance) })
                    : undefined
              }
            >
              <option value="">{t('Client de passage')}</option>
              {(customers ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>

            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">{t('Total')}</span>
                <span className="text-xl font-bold text-slate-900">{formatAr(total)}</span>
              </div>
              {settings.vatEnabled ? (
                <p className="mt-1 text-right text-xs text-slate-500">
                  {t('Dont TVA ({rate} %) : {amount}', {
                    rate: settings.vatRate,
                    amount: formatAr(vatFromGross(total, settings.vatRate)),
                  })}
                </p>
              ) : null}
            </div>

            <div>
              <Input
                label={t('Montant payé')}
                type="number"
                min={0}
                step={1}
                prefix={currencySymbol}
                value={paidInput}
                onChange={(event) => {
                  setPaidTouched(true);
                  setPaidInput(event.target.value);
                }}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPaidTouched(false);
                    setPaidInput(String(total));
                  }}
                >
                  {t('Tout payer')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPaidTouched(true);
                    setPaidInput('0');
                  }}
                >
                  {t('Tout à crédit')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={total < 2}
                  onClick={() => {
                    setPaidTouched(true);
                    setPaidInput(String(Math.floor(total / 2)));
                  }}
                >
                  {t('Moitié')}
                </Button>
              </div>
            </div>

            {remaining > 0 ? (
              <div className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-2.5 text-sm">
                <span className="font-medium text-amber-800">{t('Reste à crédit')}</span>
                <span className="font-bold text-amber-900">{formatAr(remaining)}</span>
              </div>
            ) : null}

            {Number.isFinite(paidAmount) && paidAmount > 0 ? (
              <Select label={t('Mode de paiement')} value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.label)}
                  </option>
                ))}
              </Select>
            ) : null}

            {error ? <Alert tone="error">{error}</Alert> : null}

            <Button size="lg" fullWidth onClick={onSubmit} loading={submitting} disabled={lines.length === 0}>
              {t('Valider la vente · {total}', { total: formatAr(total) })}
            </Button>
          </div>
        </Card>
      </div>

      <BarcodeScannerModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={onScan} />
    </div>
  );
}
