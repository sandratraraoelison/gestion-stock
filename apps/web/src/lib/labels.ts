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
