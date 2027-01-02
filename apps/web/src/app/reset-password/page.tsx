'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authApi } from '@/lib/api/client';
import { useT } from '@/lib/i18n';
import { Logo } from '@/components/Logo';
import { Alert } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

function ResetForm() {
  const t = useT();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError(t('Lien invalide ou expiré.'));
      return;
    }
    if (password !== confirm) {
      setError(t('Les deux mots de passe ne correspondent pas.'));
      return;
    }
    setSaving(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <Logo size="lg" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t('Nouveau mot de passe')}</h1>
        <p className="mt-1.5 text-sm text-slate-500">{t('Choisissez un nouveau mot de passe pour votre compte.')}</p>

        {done ? (
          <div className="mt-6 space-y-4">
            <Alert tone="success">{t('Mot de passe enregistré. Vous pouvez vous connecter.')}</Alert>
            <Link href="/">
              <Button fullWidth size="lg" variant="secondary">
                {t('Retour à la connexion')}
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Input
              label={t('Nouveau mot de passe')}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={6}
              hint={t('Au moins 6 caractères.')}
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
            {error ? <Alert tone="error">{error}</Alert> : null}
            <Button type="submit" variant="secondary" size="lg" fullWidth loading={saving}>
              {t('Enregistrer le mot de passe')}
            </Button>
            <p className="text-center text-sm">
              <Link href="/" className="font-medium text-brand-700 hover:text-brand-800">
                {t('Retour à la connexion')}
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  const t = useT();
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-500">{t('Chargement…')}</div>}>
      <ResetForm />
    </Suspense>
  );
}
