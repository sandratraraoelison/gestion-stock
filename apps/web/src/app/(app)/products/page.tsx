'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Package, Pencil, Plus, Search, SlidersHorizontal, Tags, Trash2, Upload } from 'lucide-react';
import { ProductDto } from '@gestion/shared';
import { ImportProductsModal } from '@/components/products/ImportProductsModal';
import { LabelPrintModal } from '@/components/products/LabelPrintModal';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { StockAdjustModal } from '@/components/products/StockAdjustModal';
import { Badge, StockBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { Input } from '@/components/ui/Input';
import { PageSizeSelect, Pagination } from '@/components/ui/Pagination';
import { useAuth } from '@/lib/auth/AuthContext';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { usePagination } from '@/lib/hooks/usePagination';
import { deleteProductLocal, listProducts } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';

export default function ProductsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const t = useT();
  const { data: products, loading } = useLiveQuery<ProductDto[]>(() => listProducts());
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [stockProduct, setStockProduct] = useState<ProductDto | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const list = products ?? [];
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return list;
    return list.filter((product) =>
      [product.name, product.sku, product.category ?? ''].some((value) => value.toLowerCase().includes(query)),
    );
  }, [products, deferredSearch]);

  const pager = usePagination(filtered, { resetKey: deferredSearch });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (product: ProductDto) => {
    setEditing(product);
    setFormOpen(true);
  };

  const onDelete = async (product: ProductDto) => {
    if (!window.confirm(t('Supprimer « {name} » ? L’historique des ventes est conservé.', { name: product.name }))) return;
    setError(null);
    try {
      await deleteProductLocal(product.id);
      scheduleSync();
      toast.success(t('Produit supprimé.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Suppression impossible.'));
      toast.error(err instanceof Error ? err.message : t('Suppression impossible.'));
    }
  };

  if (loading) return <LoadingBlock label={t('Chargement des produits…')} />;

  return (
    <div>
      <PageHeader
        title={t('Produits')}
        description={t('Catalogue, prix et niveaux de stock.')}
        action={
          <>
            <Button variant="outline" onClick={() => setLabelsOpen(true)}>
              <Tags className="h-4 w-4" /> {t('Étiquettes')}
            </Button>
            {isOwner ? (
              <>
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" /> {t('Importer CSV')}
                </Button>
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> {t('Nouveau produit')}
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {!isOwner ? (
        <div className="mb-4">
          <Alert tone="info">{t('Votre rôle de vendeur donne accès au catalogue en lecture seule. Seul le patron peut modifier les produits et les stocks.')}</Alert>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={t('Rechercher par nom, code ou catégorie…')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            aria-label={t('Rechercher un produit')}
          />
        </div>
        <PageSizeSelect value={pager.pageSize} onChange={pager.setPageSize} total={pager.total} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title={search ? t('Aucun produit trouvé') : t('Votre catalogue est vide')}
          description={search ? t('Essayez un autre mot-clé.') : t('Ajoutez votre premier produit pour commencer à vendre.')}
          action={
            isOwner && !search ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> {t('Nouveau produit')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Tableau (bureau) */}
          <Card padded={false} className="hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">{t('Produit')}</th>
                  <th className="px-4 py-3 font-medium">{t('Code')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('Prix')}</th>
                  <th className="px-4 py-3 font-medium">{t('Stock')}</th>
                  {isOwner ? <th className="px-5 py-3 text-right font-medium">{t('Actions')}</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pager.pageItems.map((product) => (
                  <tr key={product.id} className="transition-colors hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{product.name}</p>
                      {product.category ? <p className="mt-0.5 text-xs text-slate-500">{product.category}</p> : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge>{product.sku}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="font-medium text-slate-900">{formatAr(product.price)}</span>
                      <span className="block text-xs text-slate-500">/ {product.unit}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <StockBadge stockQty={product.stockQty} threshold={product.lowStockThreshold} unit={product.unit} />
                    </td>
                    {isOwner ? (
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setStockProduct(product)} title={t('Ajuster le stock')} aria-label={t('Ajuster le stock de {name}', { name: product.name })}>
                            <SlidersHorizontal className="h-4 w-4" /> {t('Stock')}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(product)} title={t('Modifier')} aria-label={t('Modifier {name}', { name: product.name })}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="hover:text-red-600" onClick={() => onDelete(product)} title={t('Supprimer')} aria-label={t('Supprimer {name}', { name: product.name })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Cartes (mobile) */}
          <div className="space-y-3 md:hidden">
            {pager.pageItems.map((product) => (
              <Card key={product.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{product.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {product.sku}
                      {product.category ? ` · ${product.category}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold text-slate-900">{formatAr(product.price)}</span>
                    <span className="block text-xs text-slate-500">/ {product.unit}</span>
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <StockBadge stockQty={product.stockQty} threshold={product.lowStockThreshold} unit={product.unit} />
                  {isOwner ? (
                    <div className="flex gap-1">
                      <Button variant="outline" size="sm" onClick={() => setStockProduct(product)} aria-label={t('Ajuster le stock de {name}', { name: product.name })}>
                        <SlidersHorizontal className="h-3.5 w-3.5" /> {t('Stock')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEdit(product)} aria-label={t('Modifier {name}', { name: product.name })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="outline" size="sm" className="text-red-600" onClick={() => onDelete(product)} aria-label={t('Supprimer {name}', { name: product.name })}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
            ))}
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

      <ProductFormModal open={formOpen} onClose={() => setFormOpen(false)} product={editing} />
      <StockAdjustModal open={Boolean(stockProduct)} onClose={() => setStockProduct(null)} product={stockProduct} />
      <ImportProductsModal open={importOpen} onClose={() => setImportOpen(false)} />
      <LabelPrintModal open={labelsOpen} onClose={() => setLabelsOpen(false)} products={filtered} />
    </div>
  );
}
