'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Building2, KeyRound, UserCog, UserPlus } from 'lucide-react';
import { ShopDto, UserDto } from '@gestion/shared';
import { authApi, shopApi } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthContext';
import { useT } from '@/lib/i18n';
import { Alert } from '../ui/EmptyState';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

/** Mentions légales de la boutique, imprimées sur la facture et l'avoir PDF. */
export function ShopLegalCard() {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [shop, setShop] = useState<ShopDto | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [nif, setNif] = useState('');
  const [stat, setStat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await shopApi.get();
      setShop(data);
      setName(data.name);
      setAddress(data.address ?? '');
      setPhone(data.phone ?? '');
      setNif(data.nif ?? '');
      setStat(data.stat ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger les informations de la boutique.'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const updated = await shopApi.update({
        name,
        address: address || null,
        phone: phone || null,
        nif: nif || null,
        stat: stat || null,
      });
      setShop(updated);
      toast.success(t('Mentions légales enregistrées.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOwner) return null;

  return (
    <Card>
      <SectionHeader
        title={t('Mentions légales')}
        description={t('Ces informations apparaissent sur la facture et l’avoir PDF.')}
      />
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('Nom de la boutique')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => undefined}
            placeholder={shop?.name ?? 'Duka'}
            wrapperClassName="sm:col-span-2"
          />
          <Input
            label={t('Adresse de la boutique')}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder={t('Ex. Analakely')}
            wrapperClassName="sm:col-span-2"
          />
          <Input
            label={t('Téléphone de la boutique')}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder={t('Ex. 034 12 345 67')}
          />
          <Input label={t('NIF')} value={nif} onChange={(event) => setNif(event.target.value)} />
          <Input label={t('STAT')} value={stat} onChange={(event) => setStat(event.target.value)} />
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="outline" loading={saving}>
            <Building2 className="h-4 w-4" /> {t('Enregistrer les mentions légales')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Changement du mot de passe du compte connecté. */
export function AccountSecurityCard() {
  const t = useT();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (next.length < 6) {
      setError(t('Le mot de passe doit contenir au moins 6 caractères.'));
      return;
    }
    if (next !== confirm) {
      setError(t('Les deux mots de passe ne correspondent pas.'));
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success(t('Mot de passe modifié.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <SectionHeader title={t('Compte et sécurité')} description={t('Changer le mot de passe')} />
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label={t('Mot de passe actuel')}
            type="password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            autoComplete="current-password"
            required
          />
          <Input
            label={t('Nouveau mot de passe')}
            type="password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            autoComplete="new-password"
            minLength={6}
            required
          />
          <Input
            label={t('Confirmer le nouveau mot de passe')}
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            minLength={6}
            required
          />
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="outline" loading={saving}>
            <KeyRound className="h-4 w-4" /> {t('Changer le mot de passe')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Gestion des comptes vendeurs (patron) : ajout, désactivation, mot de passe. */
export function SellersCard() {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addSaving, setAddSaving] = useState(false);

  const [resetUser, setResetUser] = useState<UserDto | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSaving, setResetSaving] = useState(false);

  const load = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      setUsers(await authApi.users());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de charger les vendeurs.'));
    } finally {
      setLoading(false);
    }
  }, [isOwner, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isOwner) return null;

  const toggleActive = async (seller: UserDto) => {
    setBusy(seller.id);
    setError(null);
    try {
      const updated = await authApi.setUserActive(seller.id, !(seller.active ?? true));
      setUsers((current) => current.map((item) => (item.id === seller.id ? updated : item)));
      toast.success(updated.active ? t('Compte vendeur réactivé.') : t('Compte vendeur désactivé.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setBusy(null);
    }
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    setAddError(null);
    setAddSaving(true);
    try {
      const created = await authApi.createSeller({ name: addName, email: addEmail, password: addPassword });
      setUsers((current) => [...current, created]);
      toast.success(t('Vendeur ajouté.'));
      setAddOpen(false);
      setAddName('');
      setAddEmail('');
      setAddPassword('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setAddSaving(false);
    }
  };

  const onReset = async (event: FormEvent) => {
    event.preventDefault();
    if (!resetUser) return;
    setResetError(null);
    setResetSaving(true);
    try {
      await authApi.resetUserPassword(resetUser.id, resetPassword);
      toast.success(t('Mot de passe réinitialisé.'));
      setResetUser(null);
      setResetPassword('');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setResetSaving(false);
    }
  };

  return (
    <Card>
      <SectionHeader
        title={t('Vendeurs')}
        description={t('Gérez les comptes vendeurs de la boutique.')}
        action={
          <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> {t('Ajouter un vendeur')}
          </Button>
        }
      />
      {error ? (
        <div className="mb-3">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {loading ? (
        <p className="text-sm text-slate-500">{t('Chargement…')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {users.map((account) => {
            const isSelf = account.id === user?.id;
            const active = account.active ?? true;
            return (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    {account.name}
                    <Badge tone={account.role === 'OWNER' ? 'brand' : 'neutral'}>{t(account.role === 'OWNER' ? 'Patron' : 'Vendeur')}</Badge>
                    {!active ? <Badge tone="danger">{t('Désactivé')}</Badge> : null}
                    {isSelf ? <span className="text-xs font-normal text-slate-400">({t('Vous')})</span> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{account.email}</p>
                </div>
                {!isSelf && account.role !== 'OWNER' ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setResetUser(account);
                        setResetPassword('');
                        setResetError(null);
                      }}
                    >
                      <UserCog className="h-3.5 w-3.5" /> {t('Réinitialiser le mot de passe')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className={active ? 'text-red-600' : ''}
                      onClick={() => toggleActive(account)}
                      loading={busy === account.id}
                    >
                      {active ? t('Désactiver') : t('Réactiver')}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('Ajouter un vendeur')}>
        <form id="add-seller-form" onSubmit={onCreate} className="space-y-4">
          <Input label={t('Nom')} value={addName} onChange={(event) => setAddName(event.target.value)} required />
          <Input label={t('Adresse e-mail')} type="email" value={addEmail} onChange={(event) => setAddEmail(event.target.value)} required />
          <Input
            label={t('Mot de passe')}
            type="password"
            value={addPassword}
            onChange={(event) => setAddPassword(event.target.value)}
            minLength={6}
            hint={t('Au moins 6 caractères.')}
            required
          />
          {addError ? <Alert tone="error">{addError}</Alert> : null}
        </form>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setAddOpen(false)} disabled={addSaving}>
            {t('Annuler')}
          </Button>
          <Button type="submit" form="add-seller-form" loading={addSaving}>
            {t('Créer le vendeur')}
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title={t('Réinitialiser le mot de passe')}
        description={resetUser ? `${resetUser.name} · ${resetUser.email}` : undefined}
      >
        <form id="reset-seller-form" onSubmit={onReset} className="space-y-4">
          <Input
            label={t('Nouveau mot de passe du vendeur')}
            type="password"
            value={resetPassword}
            onChange={(event) => setResetPassword(event.target.value)}
            minLength={6}
            hint={t('Au moins 6 caractères.')}
            required
          />
          {resetError ? <Alert tone="error">{resetError}</Alert> : null}
        </form>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setResetUser(null)} disabled={resetSaving}>
            {t('Annuler')}
          </Button>
          <Button type="submit" form="reset-seller-form" loading={resetSaving}>
            {t('Réinitialiser')}
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
