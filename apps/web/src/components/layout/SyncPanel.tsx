'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw, RotateCw, Trash2 } from 'lucide-react';
import { ProductDto } from '@gestion/shared';
import { formatAr, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { OutboxRecord } from '@/lib/offline/overlay';
import { listOutbox, resolveConflict } from '@/lib/offline/repository';
import { syncEngine } from '@/lib/offline/sync';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { Alert, EmptyState } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

const TYPE_LABELS: Record<string, string> = {
  'sale.create': 'Vente',
  'payment.create': 'Paiement',
  'product.create': 'Création produit',
  'product.update': 'Modification produit',
  'product.delete': 'Suppression produit',
  'stock.adjust': 'Ajustement de stock',
  'customer.create': 'Création client',
  'customer.update': 'Modification client',
};

const PENDING_HINTS: Record<string, string> = {
  'sale.create': 'Vente enregistrée sur cet appareil, en attente d’envoi.',
  'payment.create': 'Paiement enregistré sur cet appareil, en attente d’envoi.',
  'product.create': 'Produit créé sur cet appareil, en attente d’envoi.',
  'product.update': 'Modification du produit en attente d’envoi.',
  'product.delete': 'Suppression du produit en attente d’envoi.',
  'stock.adjust': 'Ajustement de stock en attente d’envoi.',
  'customer.create': 'Client créé sur cet appareil, en attente d’envoi.',
  'customer.update': 'Modification du client en attente d’envoi.',
};

function ConflictCard({ op, onResolved }: { op: OutboxRecord; onResolved: () => Promise<void> }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const isVersionConflict = op.type === 'product.update' && op.error?.code === 'stale_version';
  const serverProduct = (isVersionConflict ? op.serverValue : undefined) as ProductDto | undefined;

  const run = async (action: 'retry' | 'keep-local' | 'keep-server') => {
    setBusy(action);
    try {
      await resolveConflict(op.id, action);
      await onResolved();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">{t(TYPE_LABELS[op.type] ?? op.type)}</span>
            <span className="text-xs text-slate-500">{formatDateTime(op.createdAt)}</span>
          </div>
          <p className="mt-1 text-sm text-red-800">{op.error?.message ?? t('Conflit lors de la synchronisation.')}</p>
          {isVersionConflict && serverProduct ? (
            <p className="mt-1 text-xs text-slate-600">
              {t('Version du serveur : {name} — {price}, stock {stock}, version {version}.', {
                name: serverProduct.name,
                price: formatAr(serverProduct.price),
                stock: serverProduct.stockQty,
                version: serverProduct.version,
              })}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {isVersionConflict ? (
              <>
                <Button size="sm" variant="primary" loading={busy === 'keep-local'} disabled={busy !== null} onClick={() => run('keep-local')}>
                  {t('Garder ma version')}
                </Button>
                <Button size="sm" variant="outline" loading={busy === 'keep-server'} disabled={busy !== null} onClick={() => run('keep-server')}>
                  {t('Version du serveur')}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="primary" loading={busy === 'retry'} disabled={busy !== null} onClick={() => run('retry')}>
                  <RotateCw className="h-3.5 w-3.5" /> {t('Réessayer')}
                </Button>
                <Button size="sm" variant="outline" loading={busy === 'keep-server'} disabled={busy !== null} onClick={() => run('keep-server')}>
                  <Trash2 className="h-3.5 w-3.5" /> {op.type === 'sale.create' ? t('Annuler la vente') : t('Abandonner')}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SyncPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sync = useSyncState();
  const t = useT();
  const [ops, setOps] = useState<OutboxRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      setOps(await listOutbox());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void refresh();
  }, [open, sync.pendingCount, sync.conflictCount]);

  const handleSync = async () => {
    await syncEngine.sync();
    await refresh();
  };

  const pending = ops.filter((op) => op.status === 'pending');
  const conflicts = ops.filter((op) => op.status === 'conflict');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Synchronisation')}
      description={t('Les ventes faites hors ligne partent vers le serveur dès que la connexion revient.')}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Fermer')}
          </Button>
          <Button onClick={handleSync} loading={sync.syncing} disabled={!sync.online}>
            <RefreshCw className="h-4 w-4" /> {t('Synchroniser maintenant')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('Connexion')}</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{sync.online ? t('En ligne') : t('Hors ligne')}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('Dernière synchronisation')}</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{sync.lastSyncAt ? formatDateTime(sync.lastSyncAt) : t('Jamais')}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('File d’attente')}</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {t('{pending} en attente · {conflicts} conflit(s)', { pending: pending.length, conflicts: conflicts.length })}
            </p>
          </div>
        </div>

        {!sync.online ? (
          <Alert tone="warning">
            <span className="flex items-center gap-2">
              <CloudOff className="h-4 w-4" /> {t('Vous êtes hors ligne. Continuez à vendre : tout sera synchronisé au retour du réseau.')}
            </span>
          </Alert>
        ) : null}
        {sync.error ? <Alert tone="error">{sync.error}</Alert> : null}

        {conflicts.length > 0 ? (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">{t('Conflits à résoudre')}</h3>
            {conflicts.map((op) => (
              <ConflictCard key={op.id} op={op} onResolved={async () => { await syncEngine.sync(); await refresh(); }} />
            ))}
          </section>
        ) : null}

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">{t('Opérations en attente')}</h3>
          {loading && ops.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Chargement…')}</p>
          ) : pending.length === 0 ? (
            <EmptyState title={t('Rien en attente')} description={t('Toutes les opérations locales sont synchronisées.')} />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {pending.map((op) => (
                <li key={op.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{t(TYPE_LABELS[op.type] ?? op.type)}</p>
                    <p className="truncate text-xs text-slate-500">{t(PENDING_HINTS[op.type] ?? 'En attente d’envoi.')}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">{formatDateTime(op.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
