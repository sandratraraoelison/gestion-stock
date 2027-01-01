'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CurrencyCode, CURRENCIES } from '../currency';
import { setActiveCurrency, setActiveLocale } from '../format';

export type Language = 'fr' | 'en';
export type Theme = 'light' | 'dark';

export interface AppSettings {
  currency: CurrencyCode;
  language: Language;
  theme: Theme;
  /** Nom affiché de la boutique (vide = nom du compte). */
  shopName: string;
  /** Seuil de stock bas proposé par défaut à la création d'un produit. */
  lowStockThreshold: number;
  /** Affiche la ventilation TVA dans les ventes (prix TTC). */
  vatEnabled: boolean;
  /** Taux de TVA en pourcentage (ex. 20 pour 20 %). */
  vatRate: number;
  /** Notifications du navigateur (vente enregistrée, stock bas). */
  notifications: boolean;
}

export const SETTINGS_STORAGE_KEY = 'duka.settings';

export const DEFAULT_SETTINGS: AppSettings = {
  currency: 'MGA',
  language: 'fr',
  theme: 'light',
  shopName: '',
  lowStockThreshold: 5,
  vatEnabled: false,
  vatRate: 20,
  notifications: false,
};

interface SettingsContextValue {
  settings: AppSettings;
  /** Symbole de la devise active (Ar, €, $, £). */
  currencySymbol: string;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function sanitize(raw: unknown): AppSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppSettings>;
  const currency = typeof value.currency === 'string' && value.currency in CURRENCIES ? (value.currency as CurrencyCode) : DEFAULT_SETTINGS.currency;
  const language: Language = value.language === 'en' ? 'en' : 'fr';
  const theme: Theme = value.theme === 'dark' ? 'dark' : 'light';
  const shopName = typeof value.shopName === 'string' ? value.shopName.slice(0, 80) : '';
  const threshold = Number(value.lowStockThreshold);
  const lowStockThreshold = Number.isFinite(threshold) && threshold >= 0 ? Math.trunc(threshold) : DEFAULT_SETTINGS.lowStockThreshold;
  const vatEnabled = value.vatEnabled === true;
  const rate = Number(value.vatRate);
  const vatRate = Number.isFinite(rate) && rate >= 0 && rate <= 100 ? Math.round(rate * 100) / 100 : DEFAULT_SETTINGS.vatRate;
  const notifications = value.notifications === true;
  return { currency, language, theme, shopName, lowStockThreshold, vatEnabled, vatRate, notifications };
}

function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Applique la devise et la langue actives dès le rendu pour que les formatteurs suivent.
  setActiveCurrency(settings.currency);
  setActiveLocale(settings.language === 'en' ? 'en-US' : 'fr-FR');

  useEffect(() => {
    setSettings(loadSettings());
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = settings.language;
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    document.documentElement.style.colorScheme = settings.theme;
  }, [settings.language, settings.theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Stockage indisponible (navigation privée) : les préférences restent en mémoire.
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((current) => sanitize({ ...current, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, currencySymbol: CURRENCIES[settings.currency].symbol, updateSettings, resetSettings }),
    [settings, updateSettings, resetSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings doit être utilisé dans <SettingsProvider>.');
  return context;
}
