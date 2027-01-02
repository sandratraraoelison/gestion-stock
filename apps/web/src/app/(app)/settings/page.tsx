'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bell, Check, Database, Globe, ListChecks, Mail, Moon, Palette, Percent, Phone, RotateCcw, Save, SlidersHorizontal, Store, Sun, UserCog } from 'lucide-react';
import { CONTACT_EMAIL, CONTACT_PHONE_DISPLAY, CONTACT_PHONE_LINK, COPYRIGHT_HOLDER } from '@/lib/contact';
import { notificationPermission, requestNotificationPermission } from '@/lib/notifications';
import { vatFromGross } from '@/lib/domain/vat';
import { useAuth } from '@/lib/auth/AuthContext';
import { CURRENCIES, CURRENCY_CODES } from '@/lib/currency';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { Language, Theme, useSettings } from '@/lib/settings/SettingsContext';
import { AccountSecurityCard, ShopLegalCard } from '@/components/settings/AccountSettingsCards';
import { BackupCard, InstallAppCard, ShopPointsCard } from '@/components/settings/OperationsCards';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
];

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Clair', icon: Sun },
  { value: 'dark', label: 'Sombre', icon: Moon },
];

type SettingsTab = 'general' | 'accounts' | 'data';

const TABS: { value: SettingsTab; label: string; icon: typeof Sun }[] = [
  { value: 'general', label: 'Général', icon: SlidersHorizontal },
  { value: 'accounts', label: 'Comptes', icon: UserCog },
  { value: 'data', label: 'Données et aide', icon: Database },
];

const FEATURES: { group: string; items: string[] }[] = [
  {
    group: 'Ventes',
    items: [
      'Caisse rapide avec recherche et pagination du catalogue',
      'Panier, quantités et stock mis à jour en direct',
      'Vente au comptant, à crédit ou paiement partiel',
      'Modes de paiement : espèces, mobile money, carte',
      'TVA réglable, figée sur chaque vente et détaillée sur la facture',
      'Facture PDF téléchargeable',
      'Annulation de vente et retours avec avoir PDF',
    ],
  },
  {
    group: 'Achats et fournisseurs',
    items: [
      'Fournisseurs avec téléphone, adresse et note',
      'Bons de réception : entrée en stock et prix d’achat mis à jour',
      'Dettes fournisseurs et paiements partiels',
    ],
  },
  {
    group: 'Stock et produits',
    items: [
      'Catalogue avec code, catégorie, unité et prix',
      'Seuil de stock bas et alertes de rupture',
      'Ajustements de stock avec motif',
      'Recherche, tri et pagination des listes',
      'Inventaire physique avec comptage et écarts appliqués',
      'Valorisation du stock au prix d’achat',
      'Scan de codes-barres à la caisse avec la caméra',
      'Impression d’étiquettes produit avec code-barres',
    ],
  },
  {
    group: 'Clients et crédits',
    items: [
      'Fiches clients avec téléphone et adresse',
      'Suivi des crédits et des ventes par client',
      'Encaissement partiel ou total d’un crédit',
    ],
  },
  {
    group: 'Suivi et rapports',
    items: [
      'Tableau de bord : chiffres du jour mis à jour en direct',
      'Panier moyen, encaissé et crédit du jour',
      'Comparaison avec hier et la semaine précédente',
      'Ventes sur 7 jours et meilleures ventes',
      'Clôture du jour par mode de paiement et par vendeur (impression, CSV)',
      'Filtres par date, statut, vendeur et recherche dans les ventes',
      'Bénéfice et marge par période',
      'Rapports par mois ou par période, export CSV des ventes',
    ],
  },
  {
    group: 'Hors ligne et synchronisation',
    items: [
      'Vente et gestion sans réseau, données gardées sur l’appareil',
      'Synchronisation automatique au retour de la connexion',
      'File d’attente visible et résolution des conflits',
    ],
  },
  {
    group: 'Réglages et comptes',
    items: [
      'Devise, langue français/anglais et thème clair/sombre',
      'Notifications de vente et de stock bas',
      'Rôles patron et vendeur',
      'Nom de la boutique et seuil de stock par défaut',
      'Changement de mot de passe et mot de passe oublié',
      'Vendeurs désactivables et mot de passe réinitialisable',
      'Mentions légales (adresse, NIF, STAT) sur la facture',
      'Import de produits depuis un fichier CSV',
      'Sauvegarde complète de la boutique en JSON et restauration',
      'Journal d’audit : qui a changé un prix ou un stock, et quand',
      'Plusieurs points de vente sur un même compte',
      'Installation sur ordinateur et téléphone avec aide pas-à-pas',
      'Politique de confidentialité et sécurité des sessions',
    ],
  },
];

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const { user } = useAuth();
  const toast = useToast();
  const t = useT();
  const [threshold, setThreshold] = useState(String(settings.lowStockThreshold));
  const [vatRateInput, setVatRateInput] = useState(String(settings.vatRate));
  const [tab, setTab] = useState<SettingsTab>('general');
  const notificationsUnsupported = notificationPermission() === 'unsupported';

  const save = (patch: Parameters<typeof updateSettings>[0]) => {
    updateSettings(patch);
    toast.success(t('Paramètres enregistrés.'));
  };

  const onThresholdChange = (value: string) => {
    setThreshold(value);
    const parsed = Number(value);
    if (value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
      updateSettings({ lowStockThreshold: Math.trunc(parsed) });
    }
  };

  const onVatRateChange = (value: string) => {
    setVatRateInput(value);
    const parsed = Number(value);
    if (value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      updateSettings({ vatRate: parsed });
    }
  };

  const onReset = () => {
    resetSettings();
    setThreshold('5');
    setVatRateInput('20');
    toast.success(t('Paramètres réinitialisés.'));
  };

  return (
    <div>
      <PageHeader title={t('Paramètres')} description={t('Personnalisez Duka pour votre boutique.')} />

      <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label={t('Sections des paramètres')}>
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.value)}
              className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:text-sm ${
                active ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t(item.label)}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-5">
        {tab === 'general' ? (
          <>
        <Card>
          <SectionHeader title={t('Apparence')} description={t('Choisissez le thème et la langue de l’interface.')} />
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                <Palette className="h-4 w-4 text-slate-400" /> {t('Thème')}
              </p>
              <div className="flex gap-2">
                {THEMES.map((option) => {
                  const Icon = option.icon;
                  const active = settings.theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => save({ theme: option.value })}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'border-brand-500 bg-brand-50 text-brand-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4" /> {t(option.label)}
                      {active ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <Select
              label={t('Langue')}
              value={settings.language}
              onChange={(event) => save({ language: event.target.value as Language })}
            >
              {LANGUAGES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        <Card>
          <SectionHeader title={t('Devise')} description={t('Choisissez la devise affichée pour les montants.')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={t('Devise affichée')}
              value={settings.currency}
              onChange={(event) => save({ currency: event.target.value as typeof settings.currency })}
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {settings.language === 'en' ? CURRENCIES[code].labelEn : CURRENCIES[code].labelFr}
                </option>
              ))}
            </Select>
            <div className="flex flex-col justify-center rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">{t('Aperçu : {amount}', { amount: formatAr(18500) })}</p>
              <p className="mt-0.5 text-xl font-bold text-slate-900">{formatAr(18500)}</p>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
            <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('Les montants enregistrés ne sont pas convertis. Seul le symbole affiché change.')}
          </p>
        </Card>

        <Card>
          <SectionHeader title={t('TVA')} description={t('Affiche la TVA incluse dans les prix de vente (prix TTC).')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                <Percent className="h-4 w-4 text-slate-400" /> {t('Activer la TVA')}
              </p>
              <div className="flex gap-2">
                {[true, false].map((value) => {
                  const active = settings.vatEnabled === value;
                  return (
                    <button
                      key={String(value)}
                      type="button"
                      onClick={() => save({ vatEnabled: value })}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'border-brand-500 bg-brand-50 text-brand-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {value ? t('Activée') : t('Désactivée')}
                      {active ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
            <Input
              label={t('Taux de TVA (%)')}
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={vatRateInput}
              onChange={(event) => onVatRateChange(event.target.value)}
              onBlur={() => toast.success(t('Paramètres enregistrés.'))}
              hint={t('Exemple : 20 pour 20 %.')}
            />
          </div>
          <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500">
            {t('Aperçu pour {amount} TTC : TVA {vat}, hors taxe {net}', {
              amount: formatAr(18500),
              vat: formatAr(vatFromGross(18500, settings.vatRate)),
              net: formatAr(18500 - vatFromGross(18500, settings.vatRate)),
            })}
          </p>
        </Card>

        <Card>
          <SectionHeader title={t('Notifications')} description={t('Recevoir une alerte quand une vente est enregistrée ou quand un stock devient bas.')} />
          <div className="flex gap-2 sm:max-w-sm">
            {[true, false].map((value) => {
              const active = settings.notifications === value;
              return (
                <button
                  key={String(value)}
                  type="button"
                  onClick={async () => {
                    if (!value) {
                      save({ notifications: false });
                      return;
                    }
                    const permission = await requestNotificationPermission();
                    if (permission === 'granted') {
                      save({ notifications: true });
                    } else if (permission === 'unsupported') {
                      toast.error(t('Notifications non prises en charge sur cet appareil.'));
                    } else {
                      toast.error(t('Les notifications sont bloquées par le navigateur.'));
                    }
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-50 text-brand-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bell className="h-4 w-4" /> {value ? t('Activées') : t('Désactivées')}
                  {active ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              );
            })}
          </div>
          {notificationsUnsupported ? (
            <p className="mt-3 text-xs text-amber-700">
              {t('Notifications non prises en charge sur cet appareil.')}
            </p>
          ) : null}
        </Card>

        <Card>
          <SectionHeader title={t('Boutique')} description={t('Paramètres divers de la boutique.')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={t('Nom affiché de la boutique')}
              value={settings.shopName}
              onChange={(event) => updateSettings({ shopName: event.target.value.slice(0, 80) })}
              onBlur={() => toast.success(t('Paramètres enregistrés.'))}
              placeholder={user?.shopName ?? 'Duka'}
              hint={t('Laissez vide pour utiliser le nom de votre compte.')}
            />
            <Input
              label={t('Seuil de stock bas par défaut')}
              type="number"
              min={0}
              step={1}
              value={threshold}
              onChange={(event) => onThresholdChange(event.target.value)}
              onBlur={() => toast.success(t('Paramètres enregistrés.'))}
              hint={t('Proposé à la création d’un produit.')}
            />
          </div>
          {user ? (
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <Store className="h-3.5 w-3.5" /> {t('Nom du compte : {name}', { name: user.shopName })}
            </p>
          ) : null}
        </Card>

          </>
        ) : null}

        {tab === 'accounts' ? (
          <>
            <ShopLegalCard />
            <AccountSecurityCard />
            <Card>
              <SectionHeader
                title={t('Vendeurs et accès')}
                description={t('Ajoutez des vendeurs, désactivez un compte ou réinitialisez un mot de passe. Les vendeurs ont accès à la caisse, aux ventes, aux clients et au catalogue en lecture seule.')}
                action={
                  <Link
                    href="/sellers"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <UserCog className="h-4 w-4" /> {t('Gérer les vendeurs')} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
            </Card>
          </>
        ) : null}

        {tab === 'data' ? (
          <>
        <ShopPointsCard />
        <BackupCard />
        <InstallAppCard />

        <Card>
          <SectionHeader
            title={t('Fonctionnalités')}
            description={t('Tout ce que Duka sait faire, par domaine.')}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            {FEATURES.map((section) => (
              <div key={section.group}>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <ListChecks className="h-4 w-4 text-brand-600" /> {t(section.group)}
                </p>
                <ul className="space-y-1.5 text-sm text-slate-600">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{t(item)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader
            title={t('Retours et questions')}
            description={t('Un problème, une idée ou une question ? Écrivez-nous.')}
          />
          <ul className="space-y-2 text-sm">
            <li className="flex flex-wrap items-center justify-between gap-2">
              <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700">
                <Mail className="h-4 w-4 text-slate-400" /> {CONTACT_EMAIL}
              </a>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-xs font-medium text-brand-700 hover:underline">
                {t('Envoyer un e-mail')}
              </a>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <a href={`tel:${CONTACT_PHONE_LINK}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700">
                <Phone className="h-4 w-4 text-slate-400" /> {CONTACT_PHONE_DISPLAY}
              </a>
              <a
                href={`https://wa.me/${CONTACT_PHONE_LINK.replace('+', '')}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-brand-700 hover:underline"
              >
                {t('Écrire sur WhatsApp')}
              </a>
            </li>
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            {t('Décrivez le problème ou la question. Une réponse arrive dès que possible.')}
          </p>
        </Card>

          </>
        ) : null}

        {tab === 'general' ? (
          <>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <Save className="h-4 w-4 text-slate-400" /> {t('Les préférences sont enregistrées sur cet appareil.')}
                  </p>
                </div>
                <Button variant="outline" onClick={onReset}>
                  <RotateCcw className="h-4 w-4" /> {t('Réinitialiser les paramètres')}
                </Button>
              </div>
            </Card>
          </>
        ) : null}

        <p className="pb-2 text-center text-xs text-slate-400">
          {t('© {year} {name}. Tous droits réservés.', { year: new Date().getFullYear(), name: COPYRIGHT_HOLDER })}
          {' · '}
          <Link href="/confidentialite" className="font-medium hover:text-brand-700 hover:underline">
            {t('Politique de confidentialité')}
          </Link>
        </p>
      </div>
    </div>
  );
}
