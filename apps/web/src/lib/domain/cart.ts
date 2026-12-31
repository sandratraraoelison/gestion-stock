import { SaleLineInput } from '@gestion/shared';

export interface CartLine {
  productId: string;
  name: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  stockQty: number;
}

/** Ajoute un produit au panier sans dépasser le stock disponible. */
export function addToCart(lines: CartLine[], product: CartLine, quantity = 1): CartLine[] {
  const existing = lines.find((line) => line.productId === product.productId);
  if (existing) {
    const nextQuantity = Math.min(existing.stockQty, existing.quantity + quantity);
    return lines.map((line) =>
      line.productId === product.productId ? { ...line, quantity: nextQuantity, stockQty: product.stockQty, unitPrice: product.unitPrice } : line,
    );
  }
  if (product.stockQty <= 0) return lines;
  return [...lines, { ...product, quantity: Math.min(quantity, product.stockQty) }];
}

/** Change la quantité d'une ligne (0 retire la ligne), bornée par le stock. */
export function setLineQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  if (!Number.isFinite(quantity)) return lines;
  return lines.flatMap((line) => {
    if (line.productId !== productId) return [line];
    const clamped = Math.max(0, Math.min(Math.floor(quantity), line.stockQty));
    return clamped === 0 ? [] : [{ ...line, quantity: clamped }];
  });
}

export function removeLine(lines: CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function toSaleLines(lines: CartLine[]): SaleLineInput[] {
  return lines.map((line) => ({ productId: line.productId, quantity: line.quantity, unitPrice: line.unitPrice }));
}
