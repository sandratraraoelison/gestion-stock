'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { authApi, storeUser } from '@/lib/api/client';
import { useT } from '@/lib/i18n';
import { Logo } from '@/components/Logo';
import { Alert, LoadingBlock } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';

type PageState = 'loading' | 'done' | 'error';

export default function VerifyEmailPage() {
  const t = useT();
  const tRef = useRef(t);
  tRef.current = t;
  const [state, setState] = useState<PageState>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token') ?? '';
    if (!token) {
      setError(tRef.current('Lien de confirmation incomplet ou invalide.'));
      setState('error');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await authApi.verifyEmail(token);
        if (cancelled) return;
        // Si une session est ouverte, on met à jour le profil gardé sur l'appareil.
        try {
          storeUser(await authApi.me());
        } catch {
          // Pas connecté sur cet appareil : sans importance.
        }
        setState('done');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : tRef.current('Confirmation impossible.'));
        setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <Logo size="lg" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t('Confirmation de votre e-mail')}</h1>

        <div className="mt-6 space-y-4">
          {state === 'loading' ? <LoadingBlock label={t('Vérification du lien…')} /> : null}
          {state === 'done' ? (
            <>
              <Alert tone="success">
                {t('Votre adresse e-mail est confirmée. Le rappel a disparu de l’application.')}
              </Alert>
              <Link href="/" className="block">
                <Button fullWidth size="lg" variant="secondary">
                  {t('Continuer vers Duka')}
                </Button>
              </Link>
            </>
          ) : null}
          {state === 'error' ? (
            <>
              <Alert tone="error">{error}</Alert>
              <p className="text-sm text-slate-500">
                {t('Le lien est peut-être expiré. Depuis l’application, demandez un nouvel envoi ou contactez le support.')}
              </p>
              <Link href="/" className="block">
                <Button fullWidth size="lg" variant="secondary">
                  {t('Retour à la connexion')}
                </Button>
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
