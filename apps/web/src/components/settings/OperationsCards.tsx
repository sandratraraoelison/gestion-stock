'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Download, HardDriveDownload, MapPin, Plus, RefreshCw, Store, Upload } from 'lucide-react';
import { ShopPointDto } from '@gestion/shared';
import { authApi, backupApi } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthContext';
import { syncEngine } from '@/lib/offline/sync';
import { useT } from '@/lib/i18n';
import { Alert } from '../ui/EmptyState';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Input } from '../ui/Input';
import { useToast } from '../ui/Toast';
import { InstallAppButton } from '../layout/InstallApp';

/** Plusieurs points de vente sur un même compte. */
export function ShopPointsCard() {
  const t = useT();
  const toast = useToast();
  const { user, switchShop } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [points, setPoints] = useState<ShopPointDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [creating, setCreating] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPoints(await authApi.points());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger les points de vente.'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const created = await authApi.createPoint({ name, address: address || null });
      setPoints((current) => [...current, created]);
      setName('');
      setAddress('');
      toast.success(t('Point de vente créé.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setCreating(false);
    }
  };

  const onSwitch = async (point: ShopPointDto) => {
    setError(null);
    setSwitching(point.id);
    try {
      await switchShop(point.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Changement de point de vente impossible.'));
      setSwitching(null);
    }
  };

  // Un vendeur ne voit la carte que s'il a accès à plusieurs points de vente.
  if (!isOwner && points.length <= 1) return null;
  const activeId = user?.shopId ?? points.find((point) => point.isHome)?.id;

  return (
    <Card>
      <SectionHeader
        title={t('Points de vente')}
        description={
          isOwner
            ? t('Chaque point de vente a ses propres produits, ventes, clients et stock. Vous passez de l’un à l’autre en un clic.')
            : t('Vous avez accès à plusieurs points de vente. Choisissez celui sur lequel vous travaillez.')
        }
      />
      {loading ? (
        <p className="text-sm text-slate-500">{t('Chargement…')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {points.map((point) => {
            const active = point.id === activeId;
            return (
              <li key={point.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Store className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      {point.name}
                      {active ? <Badge tone="brand">{t('Point de vente actuel')}</Badge> : null}
                      {point.isHome ? <Badge tone="neutral">{t('Principal')}</Badge> : null}
                    </p>
                    {point.address ? (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" /> {point.address}
                      </p>
                    ) : null}
                  </div>
                </div>
                {!active ? (
                  <Button variant="outline" size="sm" onClick={() => onSwitch(point)} loading={switching === point.id} disabled={switching !== null}>
                    <RefreshCw className="h-3.5 w-3.5" /> {t('Utiliser ce point de vente')}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {isOwner ? (
      <form onSubmit={onCreate} className="mt-4 space-y-3 rounded-xl border border-dashed border-slate-300 p-4">
        <p className="text-sm font-medium text-slate-700">{t('Nouveau point de vente')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t('Nom du point de vente')} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('Ex. Boutique Analakely')} required />
          <Input label={t('Adresse')} value={address} onChange={(event) => setAddress(event.target.value)} placeholder={t('Ex. Analakely')} />
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="outline" loading={creating}>
            <Plus className="h-4 w-4" /> {t('Créer le point de vente')}
          </Button>
        </div>
      </form>
      ) : null}
    </Card>
  );
}

/** Sauvegarde complète (JSON) et restauration dans la boutique courante. */
export function BackupCard() {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!isOwner) return null;

  const onDownload = async () => {
    setError(null);
    setMessage(null);
    setDownloading(true);
    try {
      await backupApi.download();
      toast.success(t('Sauvegarde téléchargée.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('La sauvegarde n’a pas pu être générée.'));
    } finally {
      setDownloading(false);
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);
    setFileName(file.name);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setError(t('Ce fichier n’est pas une sauvegarde Duka valide.'));
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    const confirmed = window.confirm(
      t('Restaurer cette sauvegarde ? Toutes les données actuelles de cette boutique (produits, clients, ventes, achats) seront remplacées par celles du fichier. Cette action est définitive.'),
    );
    if (!confirmed) {
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setRestoring(true);
    try {
      const counts = await backupApi.restore(parsed);
      await syncEngine.sync({ full: true }).catch(() => undefined);
      setMessage(
        t('Sauvegarde restaurée : {sales} vente(s), {products} produit(s), {customers} client(s), {purchases} achat(s).', {
          sales: counts.sales ?? 0,
          products: counts.products ?? 0,
          customers: counts.customers ?? 0,
          purchases: counts.purchases ?? 0,
        }),
      );
      toast.success(t('Sauvegarde restaurée.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Restauration impossible.'));
    } finally {
      setRestoring(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Card>
      <SectionHeader
        title={t('Sauvegarde et restauration')}
        description={t('Téléchargez toutes les données de la boutique dans un fichier, et rechargez-les plus tard. Faites-le avant une restauration : elle remplace les données actuelles.')}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={onDownload} loading={downloading}>
          <Download className="h-4 w-4" /> {t('Télécharger la sauvegarde')}
        </Button>
        <input ref={inputRef} type="file" accept=".json,application/json" onChange={onFile} className="sr-only" id="backup-file" />
        <Button variant="outline" onClick={() => inputRef.current?.click()} loading={restoring}>
          <Upload className="h-4 w-4" /> {t('Restaurer une sauvegarde')}
        </Button>
        {fileName ? <span className="text-xs text-slate-500">{fileName}</span> : null}
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
        <HardDriveDownload className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t('La sauvegarde contient : produits, clients, ventes (articles, paiements, retours), fournisseurs, achats, mouvements de stock et inventaires. Elle ne contient pas les comptes ni les mots de passe.')}
      </p>
      {error ? (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {message ? (
        <div className="mt-3">
          <Alert tone="success">{message}</Alert>
        </div>
      ) : null}
    </Card>
  );
}

/** Installation de l'application (bouton natif + aide pas-à-pas). */
export function InstallAppCard() {
  const t = useT();
  return (
    <Card>
      <SectionHeader
        title={t('Installer l’application')}
        description={t('Installez Duka sur cet ordinateur ou ce téléphone : icône sur le bureau, fenêtre sans barre d’adresse, et fonctionnement hors ligne.')}
      />
      <InstallAppButton size="md" />
    </Card>
  );
}
