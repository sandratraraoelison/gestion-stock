'use client';

import { useState } from 'react';
import { Bell, Check, Globe, Moon, Palette, Percent, RotateCcw, Save, Store, Sun } from 'lucide-react';
import { notificationPermission, requestNotificationPermission } from '@/lib/notifications';
import { vatFromGross } from '@/lib/domain/vat';
import { useAuth } from '@/lib/auth/AuthContext';
import { CURRENCIES, CURRENCY_CODES } from '@/lib/currency';
import { formatAr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { Language, Theme, useSettings } from '@/lib/settings/SettingsContext';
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

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const { user } = useAuth();
  const toast = useToast();
  const t = useT();
  const [threshold, setThreshold] = useState(String(settings.lowStockThreshold));
  const [vatRateInput, setVatRateInput] = useState(String(settings.vatRate));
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

      <div className="space-y-5">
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
              hint={t('Choisissez le thème et la langue de l’interface.')}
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
      </div>
    </div>
  );
}
