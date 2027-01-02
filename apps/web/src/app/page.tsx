'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BarChart3, CloudOff, FileText, Folder, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { authApi } from '@/lib/api/client';
import { CONTACT_EMAIL } from '@/lib/contact';
import { useT } from '@/lib/i18n';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/EmptyState';

const FEATURES = [
  {
    icon: WifiOff,
    title: 'Vendez même sans réseau',
    text: 'Coupure d’électricité, réseau saturé : la caisse continue de fonctionner et synchronise au retour de la connexion.',
  },
  {
    icon: FileText,
    title: 'Factures et crédits clients',
    text: 'Paiements partiels, solde client, facture PDF : chaque vente est tracée, même à crédit.',
  },
  {
    icon: ShieldCheck,
    title: 'Patron et vendeurs',
    text: 'Chaque rôle a ses droits. Le stock, les prix et les rapports restent sous le contrôle du patron.',
  },
  {
    icon: Folder,
    title: 'Gestion des stocks',
    text: 'Suivez vos quantités, seuils et mouvements en temps réel, même hors ligne.',
  },
  {
    icon: BarChart3,
    title: 'Rapports et bénéfice',
    text: 'Visualisez vos ventes, marges et évolution par période, avec export CSV.',
  },
];

type Mode = 'login' | 'register' | 'forgot';

export default function LoginPage() {
  const { user, ready, busy, login, register, loginDemo } = useAuth();
  const t = useT();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [forgotInfo, setForgotInfo] = useState<{ emailConfigured: boolean } | null>(null);
  const [forgotBusy, setForgotBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace('/dashboard');
  }, [ready, user, router]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else {
        if (!name.trim() || !shopName.trim()) {
          setError(t('Renseignez votre nom et le nom de la boutique.'));
          return;
        }
        await register({ name, email, password, shopName });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Connexion impossible.'));
    }
  };

  const onForgot = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setForgotInfo(null);
    setForgotBusy(true);
    try {
      setForgotInfo(await authApi.forgotPassword(email));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Connexion impossible.'));
    } finally {
      setForgotBusy(false);
    }
  };

  const onDemo = async () => {
    setError(null);
    try {
      await loginDemo();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Impossible de créer la boutique de démonstration.'));
    }
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Présentation */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-teal-900 p-10 text-white lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl" />

        <div className="relative flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="text-xl font-bold tracking-tight">
            Duka<span className="text-brand-200">.</span>
          </span>
        </div>

        <div className="relative max-w-lg">
          <h1 className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            {t('La gestion de votre boutique, même quand le réseau coupe.')}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100">
            {t('Stock, ventes, factures et crédits clients. Une caisse qui fonctionne hors ligne et se synchronise dès que la connexion revient.')}
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="flex gap-4">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                    <Icon className="h-5 w-5 text-brand-100" />
                  </span>
                  <div>
                    <p className="font-semibold">{t(feature.title)}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-brand-100/90">{t(feature.text)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-brand-200/80">
          <CloudOff className="h-3.5 w-3.5" /> {t('Pensé pour les petits commerces de Madagascar.')}
        </p>
      </section>

      {/* Formulaire */}
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo size="lg" />
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'login' ? t('Content de vous revoir') : mode === 'register' ? t('Créez votre boutique') : t('Mot de passe oublié ?')}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === 'login'
              ? t('Connectez-vous pour retrouver votre stock et vos ventes.')
              : mode === 'register'
                ? t('Votre boutique est prête en quelques secondes, sans configuration.')
                : t('Renseignez votre adresse e-mail : nous envoyons un lien pour choisir un nouveau mot de passe.')}
          </p>

          <Button
            variant="outline"
            size="lg"
            fullWidth
            className="mt-6 border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
            onClick={onDemo}
            loading={busy && !email}
            disabled={busy}
          >
            <Sparkles className="h-4 w-4" /> {busy && !email ? t('Connexion au serveur…') : t('Tester sans compte')}
            {busy && !email ? null : <ArrowRight className="h-4 w-4" />}
          </Button>
          <p className="mt-2 text-center text-xs text-slate-500">
            {t('Ouvre une boutique de démo déjà remplie (produits, ventes, crédits).')}
          </p>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            {t('ou avec un compte')}
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={mode === 'forgot' ? onForgot : onSubmit} className="space-y-4">
            {mode === 'register' ? (
              <>
                <Input label={t('Votre nom')} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex. Hanitra Rasoa')} autoComplete="name" required />
                <Input
                  label={t('Nom de la boutique')}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder={t('Ex. Épicerie Tsiky')}
                  autoComplete="organization"
                  required
                />
              </>
            ) : null}
            <Input
              label={t('Adresse e-mail')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('vous@exemple.mg')}
              autoComplete="email"
              required
            />
            {mode !== 'forgot' ? (
              <>
                <Input
                  label={t('Mot de passe')}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'register' ? 6 : undefined}
                  required
                />
                {mode === 'login' ? (
                  <div className="text-right">
                    <button
                      type="button"
                      className="text-xs font-medium text-brand-700 hover:text-brand-800"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setForgotInfo(null);
                      }}
                    >
                      {t('Mot de passe oublié ?')}
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}

            {forgotInfo ? (
              <Alert tone="info">
                {t('Si un compte existe pour cette adresse, un lien de réinitialisation a été envoyé.')}
                {!forgotInfo.emailConfigured ? (
                  <span className="mt-1 block">
                    {t('L’envoi d’e-mails n’est pas encore configuré sur ce serveur. Contactez le support : {email}.', { email: CONTACT_EMAIL })}
                  </span>
                ) : null}
              </Alert>
            ) : null}

            {error ? <Alert tone="error">{error}</Alert> : null}

            {mode === 'forgot' ? (
              <Button type="submit" variant="secondary" size="lg" fullWidth loading={forgotBusy} disabled={forgotBusy}>
                {t('Envoyer le lien')}
              </Button>
            ) : (
              <Button type="submit" variant="secondary" size="lg" fullWidth loading={busy && !!email} disabled={busy}>
                {mode === 'login' ? t('Se connecter') : t('Créer ma boutique')}
              </Button>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            {mode === 'forgot'
              ? t('Vous avez déjà un compte ?')
              : mode === 'login'
                ? t('Pas encore de boutique ?')
                : t('Vous avez déjà un compte ?')}{' '}
            <button
              type="button"
              className="font-semibold text-brand-700 hover:text-brand-800"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
                setForgotInfo(null);
              }}
            >
              {mode === 'login' ? t('Créer un compte') : t('Se connecter')}
            </button>
          </p>

          <p className="mt-8 text-center text-xs text-slate-400">
            {t('Installez Duka depuis le menu de votre navigateur pour l’utiliser comme une application.')}
          </p>
          <p className="mt-2 text-center text-xs text-slate-400">
            <Link href="/confidentialite" className="font-medium hover:text-brand-700 hover:underline">
              {t('Politique de confidentialité')}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
