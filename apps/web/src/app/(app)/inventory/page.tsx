'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ClipboardCheck, Plus, Trash2 } from 'lucide-react';
import { InventorySessionDto } from '@gestion/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { Alert, EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth/AuthContext';
import { inventoryApi } from '@/lib/api/client';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';

function sessionGaps(session: InventorySessionDto): { counted: number; gaps: number } {
  let counted = 0;
  let gaps = 0;
  for (const item of session.items) {
    if (item.countedQty !== null && item.countedQty !== undefined) {
      counted += 1;
      if (item.countedQty !== item.expectedQty) gaps += 1;
    }
  }
  return { counted, gaps };
}

export default function InventoryPage() {
  const t = useT();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const toast = useToast();

  const [sessions, setSessions] = useState<InventorySessionDto[]>([]);
  const [selected, setSelected] = useState<InventorySessionDto | null>(null);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      setSessions(await inventoryApi.list());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger l’inventaire.'));
    } finally {
      setLoading(false);
    }
  }, [isOwner, t]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openSession = (session: InventorySessionDto) => {
    setSelected(session);
    const next: Record<string, string> = {};
    for (const item of session.items) {
      next[item.productId] = item.countedQty === null || item.countedQty === undefined ? '' : String(item.countedQty);
    }
    setCounts(next);
    setError(null);
  };

  const startSession = async () => {
    setBusy('new');
    setError(null);
    try {
      const session = await inventoryApi.create();
      setSessions((current) => [session, ...current]);
      openSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setBusy(null);
    }
  };

  const parseCounts = () =>
    Object.entries(counts).map(([productId, raw]) => {
      const trimmed = raw.trim();
      const parsed = trimmed === '' ? null : Number(trimmed);
      return { productId, countedQty: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : null };
    });

  const saveCounts = async (): Promise<InventorySessionDto | null> => {
    if (!selected) return null;
    setBusy('save');
    setError(null);
    try {
      const updated = await inventoryApi.updateCounts(selected.id, parseCounts());
      setSelected(updated);
      setSessions((current) => current.map((session) => (session.id === updated.id ? updated : session)));
      toast.success(t('Comptage enregistré.'));
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : t('Enregistrement impossible.');
      setError(message);
      toast.error(message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const closeSession = async () => {
    if (!selected) return;
    const { counted, gaps } = sessionGaps(selected);
    if (Object.values(counts).some((value) => value.trim() !== '')) {
      const saved = await saveCounts();
      if (!saved) return;
      if (sessionGaps(saved).counted === 0) {
        setError(t('Saisissez au moins une quantité comptée.'));
        return;
      }
    } else if (counted === 0) {
      setError(t('Saisissez au moins une quantité comptée.'));
      return;
    }
    if (!window.confirm(t('Clôturer l’inventaire ? Les écarts seront appliqués au stock.'))) return;
    setBusy('close');
    setError(null);
    try {
      const closed = await inventoryApi.close(selected.id);
      setSelected(closed);
      setSessions((current) => current.map((session) => (session.id === closed.id ? closed : session)));
      toast.success(t('Inventaire clôturé : les écarts ont été appliqués au stock.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setBusy(null);
    }
    void gaps;
  };

  const discardSession = async () => {
    if (!selected) return;
    if (!window.confirm(t('Abandonner l’inventaire en cours ? Aucun écart ne sera appliqué.'))) return;
    setBusy('discard');
    setError(null);
    try {
      await inventoryApi.remove(selected.id);
      setSessions((current) => current.filter((session) => session.id !== selected.id));
      setSelected(null);
      toast.success(t('Inventaire abandonné.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Suppression impossible.'));
    } finally {
      setBusy(null);
    }
  };

  const liveGaps = useMemo(() => {
    if (!selected) return { counted: 0, gaps: 0 };
    let counted = 0;
    let gaps = 0;
    for (const item of selected.items) {
      const raw = counts[item.productId];
      if (raw === undefined || raw.trim() === '') continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) continue;
      counted += 1;
      if (Math.trunc(value) !== item.expectedQty) gaps += 1;
    }
    return { counted, gaps };
  }, [selected, counts]);

  if (!isOwner) {
    return (
      <div>
        <PageHeader title={t('Inventaire')} description={t('Comptez le stock réel, puis clôturez pour corriger les écarts.')} />
        <Alert tone="info">{t('Réservé au patron.')}</Alert>
      </div>
    );
  }

  if (loading) return <LoadingBlock label={t('Chargement de l’inventaire…')} />;

  if (selected) {
    const isOpen = selected.status === 'OPEN';
    return (
      <div>
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> {t('Inventaire')}
        </button>

        <PageHeader
          title={selected.note || t('Inventaire')}
          description={`${formatDateTime(selected.createdAt)}${selected.createdByName ? ` · ${selected.createdByName}` : ''}`}
          action={
            isOpen ? (
              <>
                <Button variant="outline" onClick={discardSession} loading={busy === 'discard'} disabled={busy !== null}>
                  <Trash2 className="h-4 w-4" /> {t('Abandonner l’inventaire')}
                </Button>
                <Button variant="outline" onClick={saveCounts} loading={busy === 'save'} disabled={busy !== null}>
                  {t('Enregistrer le comptage')}
                </Button>
                <Button onClick={closeSession} loading={busy === 'close'} disabled={busy !== null}>
                  {t('Clôturer l’inventaire')}
                </Button>
              </>
            ) : (
              <Badge tone="success">{t('Inventaire clôturé')}</Badge>
            )
          }
        />

        {error ? (
          <div className="mb-4">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : null}

        <Card padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
            <SectionHeader
              title={t('Tous les produits')}
              description={isOpen ? t('Comptez le stock réel, puis clôturez pour corriger les écarts.') : t('Inventaire clôturé : les écarts ont été appliqués au stock.')}
            />
            {isOpen ? (
              <Badge tone={liveGaps.gaps > 0 ? 'warning' : 'neutral'}>
                {t('Écarts à appliquer au stock : {n}', { n: liveGaps.gaps })}
              </Badge>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t('Produit')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{t('Théorique')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{t('Compté')}</th>
                  <th className="px-5 py-2.5 text-right font-medium">{t('Écart')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selected.items.map((item) => {
                  const raw = counts[item.productId] ?? '';
                  const parsed = raw.trim() === '' ? null : Number(raw);
                  const valid = parsed !== null && Number.isFinite(parsed) && parsed >= 0;
                  const gap = valid ? Math.trunc(parsed) - item.expectedQty : null;
                  return (
                    <tr key={item.id}>
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="text-xs text-slate-500">
                          {item.sku} · {t('{n} en stock', { n: `${item.expectedQty} ${item.unit}` })}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">
                        {item.expectedQty} {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {isOpen ? (
                          <Input
                            type="number"
                            min={0}
                            step={1}
                            value={raw}
                            onChange={(event) => setCounts((current) => ({ ...current, [item.productId]: event.target.value }))}
                            wrapperClassName="ml-auto w-24"
                            className="text-right"
                            aria-label={t('Compté')}
                            placeholder="—"
                          />
                        ) : (
                          <span className="text-slate-700">
                            {item.countedQty === null || item.countedQty === undefined ? t('Non compté') : `${item.countedQty} ${item.unit}`}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {gap === null ? (
                          <span className="text-xs text-slate-400">{t('Non compté')}</span>
                        ) : gap === 0 ? (
                          <Badge tone="success">0</Badge>
                        ) : (
                          <Badge tone={gap < 0 ? 'danger' : 'info'}>
                            {gap > 0 ? '+' : ''}
                            {gap} {item.unit}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {isOpen ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
              <Button variant="outline" onClick={saveCounts} loading={busy === 'save'} disabled={busy !== null}>
                {t('Enregistrer le comptage')}
              </Button>
              <Button onClick={closeSession} loading={busy === 'close'} disabled={busy !== null}>
                {t('Clôturer l’inventaire')}
              </Button>
            </div>
          ) : null}
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('Inventaire')}
        description={t('Comptez le stock réel, puis clôturez pour corriger les écarts.')}
        action={
          <Button onClick={startSession} loading={busy === 'new'}>
            <Plus className="h-4 w-4" /> {t('Nouvel inventaire')}
          </Button>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {sessions.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title={t('Aucun inventaire')}
          description={t('Lancez un inventaire pour comparer le stock réel au stock enregistré.')}
          action={
            <Button onClick={startSession} loading={busy === 'new'}>
              <Plus className="h-4 w-4" /> {t('Démarrer l’inventaire')}
            </Button>
          }
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-slate-100">
            {sessions.map((session) => {
              const { counted, gaps } = sessionGaps(session);
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => openSession(session)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{formatDateTime(session.createdAt)}</span>
                        {session.status === 'OPEN' ? (
                          <Badge tone="warning">{t('Inventaire en cours')}</Badge>
                        ) : (
                          <Badge tone="success">{t('Inventaire clôturé')}</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {session.note ? `${session.note} · ` : ''}
                        {t('{n} compté(s) · {m} écart(s)', { n: counted, m: gaps })}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-brand-700">{t('Détail')}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
