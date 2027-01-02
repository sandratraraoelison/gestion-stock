'use client';

import { useCallback, useEffect, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { AuditLogDto } from '@gestion/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { useAuth } from '@/lib/auth/AuthContext';
import { auditApi } from '@/lib/api/client';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';

const ACTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Toutes les actions' },
  { value: 'product.create', label: 'Création produit' },
  { value: 'product.update', label: 'Modification produit' },
  { value: 'product.delete', label: 'Suppression produit' },
  { value: 'product.import', label: 'Import de produits' },
  { value: 'stock.adjust', label: 'Mouvement de stock' },
  { value: 'sale.create', label: 'Vente' },
  { value: 'sale.cancel', label: 'Annulation de vente' },
  { value: 'sale.return', label: 'Retour / avoir' },
  { value: 'payment.create', label: 'Paiement client' },
  { value: 'purchase.create', label: 'Achat fournisseur' },
  { value: 'purchase.payment', label: 'Paiement fournisseur' },
  { value: 'inventory.close', label: 'Inventaire clôturé' },
  { value: 'supplier.create', label: 'Fournisseur ajouté' },
  { value: 'supplier.update', label: 'Fournisseur modifié' },
  { value: 'user.create', label: 'Vendeur créé' },
  { value: 'user.active', label: 'Compte vendeur' },
  { value: 'user.password-reset', label: 'Mot de passe vendeur' },
  { value: 'user.shops', label: 'Points de vente vendeur' },
  { value: 'auth.login-failed', label: 'Connexion échouée' },
  { value: 'user.email-verified', label: 'E-mail confirmé' },
  { value: 'backup.restore', label: 'Restauration' },
  { value: 'shop.create', label: 'Point de vente créé' },
];

const ACTION_LABELS: Record<string, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand' }> = {
  'product.create': { label: 'Création produit', tone: 'info' },
  'product.update': { label: 'Modification produit', tone: 'brand' },
  'product.delete': { label: 'Suppression produit', tone: 'danger' },
  'product.import': { label: 'Import de produits', tone: 'info' },
  'stock.adjust': { label: 'Mouvement de stock', tone: 'warning' },
  'sale.create': { label: 'Vente', tone: 'success' },
  'sale.cancel': { label: 'Annulation de vente', tone: 'danger' },
  'sale.return': { label: 'Retour / avoir', tone: 'warning' },
  'payment.create': { label: 'Paiement client', tone: 'success' },
  'purchase.create': { label: 'Achat fournisseur', tone: 'info' },
  'purchase.payment': { label: 'Paiement fournisseur', tone: 'info' },
  'inventory.close': { label: 'Inventaire clôturé', tone: 'brand' },
  'supplier.create': { label: 'Fournisseur ajouté', tone: 'neutral' },
  'supplier.update': { label: 'Fournisseur modifié', tone: 'neutral' },
  'user.create': { label: 'Vendeur créé', tone: 'neutral' },
  'user.active': { label: 'Compte vendeur', tone: 'neutral' },
  'user.password-reset': { label: 'Mot de passe vendeur', tone: 'neutral' },
  'user.shops': { label: 'Points de vente vendeur', tone: 'neutral' },
  'auth.login-failed': { label: 'Connexion échouée', tone: 'warning' },
  'user.email-verified': { label: 'E-mail confirmé', tone: 'success' },
  'backup.restore': { label: 'Restauration', tone: 'danger' },
  'shop.create': { label: 'Point de vente créé', tone: 'neutral' },
};

export default function AuditPage() {
  const t = useT();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await auditApi.list({
        action: action || undefined,
        search: search.trim() || undefined,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
      });
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger le journal d’audit.'));
    } finally {
      setLoading(false);
    }
  }, [isOwner, action, search, from, to, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  if (!isOwner) {
    return (
      <div>
        <PageHeader title={t('Journal d’audit')} description={t('Qui a changé un prix ou un stock, et quand.')} />
        <Alert tone="info">{t('Réservé au patron.')}</Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('Journal d’audit')}
        description={t('Qui a changé un prix ou un stock, et quand.')}
        action={
          <Button variant="outline" onClick={() => void load()} loading={loading}>
            {t('Actualiser')}
          </Button>
        }
      />

      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label={t('Action')} value={action} onChange={(event) => setAction(event.target.value)}>
            {ACTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </Select>
          <Input
            label={t('Rechercher')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Produit, vendeur, numéro…')}
          />
          <Input label={t('Du')} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <Input label={t('Au')} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
      </Card>

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {loading && logs.length === 0 ? (
        <LoadingBlock label={t('Chargement du journal…')} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-5 w-5" />}
          title={t('Aucune entrée')}
          description={t('Les modifications de prix, de stock, les ventes, les achats et les retours apparaissent ici.')}
        />
      ) : (
        <Card padded={false}>
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-xs text-slate-500">
            <Search className="h-3.5 w-3.5" /> {t('{n} entrée(s) — les plus récentes en premier', { n: logs.length })}
          </div>
          <ul className="divide-y divide-slate-100">
            {logs.map((log) => {
              const config = ACTION_LABELS[log.action] ?? { label: log.action, tone: 'neutral' as const };
              return (
                <li key={log.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={config.tone}>{t(config.label)}</Badge>
                      <span className="text-xs font-medium text-slate-700">{log.userName}</span>
                      <span className="text-xs text-slate-400">{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{log.summary}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
