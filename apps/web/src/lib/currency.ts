export type CurrencyCode = 'MGA' | 'EUR' | 'USD' | 'GBP';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  /** Symbole placé avant le montant (ex. $18,500) au lieu d'après (18 500 Ar). */
  prefix: boolean;
  labelFr: string;
  labelEn: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyOption> = {
  MGA: { code: 'MGA', symbol: 'Ar', prefix: false, labelFr: 'Ariary malgache (Ar)', labelEn: 'Malagasy ariary (Ar)' },
  EUR: { code: 'EUR', symbol: '€', prefix: false, labelFr: 'Euro (€)', labelEn: 'Euro (€)' },
  USD: { code: 'USD', symbol: '$', prefix: true, labelFr: 'Dollar américain ($)', labelEn: 'US dollar ($)' },
  GBP: { code: 'GBP', symbol: '£', prefix: true, labelFr: 'Livre sterling (£)', labelEn: 'Pound sterling (£)' },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];
