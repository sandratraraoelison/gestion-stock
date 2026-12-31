import { PaymentMethod, Role } from '@gestion/shared';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Espèces',
  MOBILE_MONEY: 'Mobile money',
  CARD: 'Carte',
};

export function paymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Patron',
  SELLER: 'Vendeur',
};

export const DEFAULT_UNIT = 'pièce';
export const MAX_UNIT_LENGTH = 20;

/** Suggestions d'unités proposées dans le formulaire produit (texte libre accepté). */
export const PRODUCT_UNITS = [
  'pièce',
  'paire',
  'douzaine',
  'kg',
  'g',
  'litre',
  'ml',
  'sac',
  'paquet',
  'sachet',
  'boîte',
  'bouteille',
  'carton',
  'tube',
  'mètre',
];
