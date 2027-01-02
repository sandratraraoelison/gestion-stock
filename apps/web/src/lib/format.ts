import { CurrencyCode, CURRENCIES } from './currency';

let activeCurrency: CurrencyCode = 'MGA';
let activeLocale = 'fr-FR';

/** Appelés par SettingsProvider pour appliquer la devise et la langue choisies. */
export function setActiveCurrency(currency: CurrencyCode): void {
  activeCurrency = currency;
}

export function setActiveLocale(locale: string): void {
  activeLocale = locale;
}

export function currencySymbol(): string {
  return CURRENCIES[activeCurrency].symbol;
}

/** 18500 -> « 18 500 Ar » (ou « 18 500 € », « $18,500 » selon la devise). */
export function formatAr(amount: number): string {
  const value = Math.round(amount || 0);
  const formatted = new Intl.NumberFormat(activeLocale, { maximumFractionDigits: 0 }).format(value);
  const currency = CURRENCIES[activeCurrency];
  return currency.prefix ? `${currency.symbol}${formatted}` : `${formatted} ${currency.symbol}`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(activeLocale, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(activeLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatDayLabel(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00`);
  if (activeLocale.startsWith('en')) {
    // Certains navigateurs mettent le jour avant le nom du jour (« 27 Sun ») : on force « Sun 27 ».
    const weekday = date.toLocaleDateString(activeLocale, { weekday: 'short' });
    const day = date.toLocaleDateString(activeLocale, { day: 'numeric' });
    return `${weekday} ${day}`;
  }
  return date.toLocaleDateString(activeLocale, { weekday: 'short', day: 'numeric' });
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(activeLocale, { hour: '2-digit', minute: '2-digit' });
}
